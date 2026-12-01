param(
    [Parameter(Mandatory)]
    [ValidatePattern('^0x[0-9a-fA-F]{40}$')]
    [string]$Deployer,
    [string]$BudgetBaseUnits = '604800000000000000000000',
    [UInt64]$DurationSeconds = 604800
)

$ErrorActionPreference = 'Stop'
if (!$env:SEPOLIA_RPC_URL) { throw 'Set SEPOLIA_RPC_URL in this terminal first.' }
if ($Deployer -eq '0x0000000000000000000000000000000000000000') { throw 'Use a dedicated test deployer.' }
if ($BudgetBaseUnits -notmatch '^[0-9]{1,39}$') { throw 'Budget must be an integer in RWD base units.' }
$budget = [bigint]::Parse($BudgetBaseUnits)
$duration = [bigint]$DurationSeconds
if ($duration -eq 0 -or $budget -lt $duration -or $budget -gt [bigint]'340282366920938463463374607431768211455') {
    throw 'Use a uint128 budget and a positive duration with at least one base unit of reward per second.'
}

$chain = cast chain-id --rpc-url $env:SEPOLIA_RPC_URL
if ($LASTEXITCODE -or $chain -ne '11155111') { throw 'Expected Sepolia chain ID 11155111.' }
$balance = cast balance $Deployer --rpc-url $env:SEPOLIA_RPC_URL
if ($LASTEXITCODE) { throw 'Could not read the test deployer balance.' }
Write-Output "Chain: $chain | Deployer: $Deployer | Balance: $balance wei | Budget: $budget RWD base units | Duration: $DurationSeconds seconds"

Push-Location (Join-Path $PSScriptRoot '..')
try {
    forge script script/DeploySepolia.s.sol:DeploySepolia --rpc-url $env:SEPOLIA_RPC_URL --sender $Deployer --offline --sig 'run(address,uint128,uint64)' $Deployer $BudgetBaseUnits $DurationSeconds
    if ($LASTEXITCODE) { throw 'Deployment simulation failed.' }
} finally {
    Pop-Location
}
