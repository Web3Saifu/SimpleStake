param(
    [ValidateRange(1, 65535)][int]$Port = 8558,
    [ValidatePattern('^0x[0-9a-fA-F]{40}$')][string]$Learner
)

$ErrorActionPreference = 'Stop'
$rpc = "http://127.0.0.1:$Port"
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path

function Read-Chain {
    $result = & cast @args --rpc-url $rpc
    if ($LASTEXITCODE) { throw "Cast failed during $($args[0])." }
    ($result -join "`n").Trim()
}

function Send-Local {
    $receipt = Read-Chain send --unlocked @args --json | ConvertFrom-Json
    if ($receipt.status -ne '0x1') { throw 'A setup transaction reverted. Inspect the node before retrying.' }
}

function Public-Receipt($entry) {
    $receipt = Read-Chain receipt $entry.transactionHash --json | ConvertFrom-Json
    if ($receipt.status -ne '0x1' -or $receipt.contractAddress -ne $entry.contractAddress -or
        $receipt.blockHash -ne $entry.blockHash -or (Read-Chain code $entry.contractAddress) -notmatch '^0x[0-9a-fA-F]{2,}$') {
        throw 'A deployment receipt or its runtime code could not be verified.'
    }
    [ordered]@{address=$receipt.contractAddress; transactionHash=$receipt.transactionHash; blockHash=$receipt.blockHash}
}

if ((Read-Chain chain-id) -ne '31337' -or (Read-Chain rpc web3_clientVersion) -notmatch 'anvil' -or
    (Read-Chain block-number) -ne '0') { throw 'Start a fresh disposable Anvil on this port with chain ID 31337.' }
$accounts = Read-Chain rpc eth_accounts | ConvertFrom-Json
$owner = $accounts[0]
if (!$Learner) { $Learner = $accounts[1] }
if ($owner -notmatch '^0x[0-9a-fA-F]{40}$' -or $Learner -notmatch '^0x[0-9a-fA-F]{40}$' -or
    $Learner -eq $owner -or $Learner -eq '0x0000000000000000000000000000000000000000') {
    throw 'Use a separate, nonzero disposable learner address.'
}

Push-Location (Join-Path $root 'contracts')
try {
    & forge script script/DeployTokens.s.sol:DeployTokens --rpc-url $rpc --sender $owner --unlocked --broadcast --offline
    if ($LASTEXITCODE) { throw 'Token deployment failed.' }
    $tokens = (Get-Content broadcast/DeployTokens.s.sol/31337/run-latest.json -Raw | ConvertFrom-Json).receipts
    $stk = Public-Receipt $tokens[0]
    $rwd = Public-Receipt $tokens[1]
    & forge script script/DeployPool.s.sol:DeployPool --rpc-url $rpc --sender $owner --unlocked --broadcast --offline --sig 'run(address,address)' $stk.address $rwd.address
    if ($LASTEXITCODE) { throw 'Pool deployment failed.' }
    $receipt = (Get-Content broadcast/DeployPool.s.sol/31337/run-latest.json -Raw | ConvertFrom-Json).receipts[0]
    $pool = Public-Receipt $receipt

    if ((Read-Chain call $pool.address 'stakingToken()(address)') -ne $stk.address -or
        (Read-Chain call $pool.address 'rewardToken()(address)') -ne $rwd.address -or
        (Read-Chain call $pool.address 'owner()(address)') -ne $owner) { throw 'Unexpected pool token binding or owner.' }
    $budget = '86400000000000000000000'
    Send-Local --from $owner $stk.address 'mint(address,uint256)' $Learner '10000000000000000000'
    if ($Learner -ne $accounts[1]) { Send-Local --from $owner --value 1ether $Learner }
    Send-Local --from $owner $rwd.address 'mint(address,uint256)' $pool.address $budget
    Send-Local --from $owner $pool.address 'activate(uint128,uint64)' $budget 86400
    if (((Read-Chain call $stk.address 'balanceOf(address)(uint256)' $Learner) -split '\s+')[0] -ne '10000000000000000000' -or
        ((Read-Chain call $pool.address 'rewardRate()(uint256)') -split '\s+')[0] -ne '1000000000000000000') {
        throw 'Unexpected learner balance or reward rate.'
    }
    $record = [ordered]@{chainId=31337; rpcUrl=$rpc; pool=$pool; token=$stk; rewardToken=$rwd}
    $destination = Join-Path $root 'deployments/31337-rewards-active.json'
    $temporary = "$destination.$PID.tmp"
    try {
        [IO.File]::WriteAllText($temporary, ($record | ConvertTo-Json -Depth 4) + [Environment]::NewLine)
        Move-Item -LiteralPath $temporary -Destination $destination -Force
    } finally {
        if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary }
    }
    Write-Output "Demo ready at $rpc. Learner $Learner has 10 STK. Pool: $($pool.address)"
} finally {
    Pop-Location
}
