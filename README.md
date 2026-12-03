# SimpleStake

An educational ERC-20 staking dApp built one human-approved phase at a time.

Connect a test wallet, approve STK for the pool, stake STK, and claim RWD. The dashboard shows your balance, allowance, deposit, earned rewards and the reward schedule.

## Current state

The local workflow was tested on Anvil, including the dashboard with a simulated wallet. Public Sepolia deployment, real MetaMask verification, external dependency advisory checks and an independent audit remain open.

This project is educational, not production-ready or independently audited. Mainnet deployment is excluded.

## Run the local demo

You need Git, Foundry, Node.js and npm. The version table below lists the recorded versions. Run these commands once from the repository root:

```powershell
git submodule update --init
forge build --root contracts
npm.cmd --prefix frontend ci
```

1. In a separate terminal, start the local blockchain and leave it running.

   ```powershell
   anvil --host 127.0.0.1 --port 8558 --chain-id 31337
   ```

2. From the repository root, run the setup script. It deploys STK, RWD and the pool, funds a one-day schedule at 1 RWD per second, and gives the learner 10 test STK. It replaces the dashboard's [active deployment record](deployments/31337-rewards-active.json) with the verified receipts from this node.

   ```powershell
   $env:NO_PROXY = '127.0.0.1,localhost'
   powershell -NoProfile -ExecutionPolicy RemoteSigned -File contracts/script/StartLocalDemo.ps1
   ```

   The default learner is Anvil account index 1, the second listed account. Use it only in a disposable wallet profile on this local chain. If you already have a separate disposable MetaMask account, pass its public address with `-Learner 0x...` to fund it with 10 STK and 1 local ETH. Keep keys and recovery phrases private.

3. Start the frontend and open the address Vite prints. In MetaMask, select the funded account and configure the network with chain ID `31337` and RPC URL `http://127.0.0.1:8558`.

   ```powershell
   npm.cmd --prefix frontend run dev -- --host 127.0.0.1
   ```

4. Enter **5 STK**, click **Approve STK**, and wait for confirmation. Click **Stake**, then enter **2 STK** and click **Withdraw**. You should see 7 STK in your wallet and 3 STK in your deposit. Let another block be mined and try **Claim RWD** when earned rewards are positive.

### If the demo stops working

- **Wrong network or deployment.** Check both the chain ID and the RPC URL. Different Anvil nodes can share chain ID 31337.
- **Pool data unavailable after Anvil restarts.** The old receipts belong to the previous in-memory chain. On a fresh node, rerun setup and restart the frontend.
- **Confirmed transaction, stale balances.** Click **Refresh pool data**. This retries the read and sends no transaction.
- **Earned RWD stays flat.** Anvil needs a later block. On your disposable node, you can mine one with `cast rpc evm_mine --rpc-url http://127.0.0.1:8558`.
- **Schedule ended.** You can still withdraw and claim from that chain. To practise new stakes, set up a fresh disposable node.

### Run the checks

```powershell
forge test --root contracts
forge fmt --root contracts --check
npm.cmd --prefix frontend run build
```

## Start here

**Balance exercise.** With Anvil running and the deployment record current, connect a local test account. Compare the dashboard with the PowerShell commands below. Change accounts and repeat. Use **Refresh** after a local transfer. After restarting an in-memory Anvil, rerun the local deployment helper and restart the frontend (rebuild if serving the production bundle).

```powershell
# From the repository root
$stkRecord = Get-Content deployments/31337.json -Raw | ConvertFrom-Json
$account = Read-Host 'Connected public wallet address'
cast call $stkRecord.tokens.STK.address 'balanceOf(address)(uint256)' $account --rpc-url http://127.0.0.1:8545
```

| Document | Read it to understand |
| --- | --- |
| [GOALS.md](GOALS.md) | Requirements, business rules, architecture, scope, and security boundaries. |
| [PLANS.md](PLANS.md) | The 20 phases, dependencies, acceptance criteria, and progress. |
| [AGENTS.md](AGENTS.md) | How the AI should work and which actions need approval. |
| [LEARNING_LOG.md](LEARNING_LOG.md) | Actual decisions, verification evidence, and learning status. |

## How the dashboard and contracts work together

**Reads.** The dashboard gets the selected account from wagmi. viem asks Anvil for balances and other contract data by RPC. TanStack Query caches the results and refreshes them. [Pool reader](frontend/src/pool.ts)

**Stake.** Approval gives the pool permission to spend your STK. The dashboard simulates your stake, your wallet signs it, and the pool calls STK's `transferFrom`. The pool records your deposit. The dashboard checks the receipt and reads the updated values. [Dashboard](frontend/src/PoolDashboard.tsx) · [Pool contract](contracts/src/StakingPool.sol)

**Claim.** The pool calculates your earned RWD, clears what it owes you, and transfers RWD to your wallet. The dashboard waits for the receipt and then reads both reward values again.

**Take into your next project.** Verify chain and deployment before writing, use integer base units for token amounts, keep receipt status separate from data refresh, and test the rules that should hold across many transactions.

## Development versions

| Tool | Observed | Project baseline |
| --- | --- | --- |
| Git for Windows | `2.50.1.windows.1` | Retain for local Git setup |
| Forge, Anvil, Cast | `1.7.1`, commit `4072e48705af9d93e3c0f6e29e93b5e9a40caed8` | Retain [Foundry 1.7.1](https://github.com/foundry-rs/foundry/releases/tag/v1.7.1) |
| Node.js and npm | `22.17.1` and `10.9.2` | Installed pair meets the declared Vite engine range. Target [Node 22.23.5 LTS](https://nodejs.org/en/blog/release/v22.23.5) with [bundled npm 10.9.9](https://raw.githubusercontent.com/nodejs/node/v22.23.5/deps/npm/package.json) before frontend setup, pending approval for that installation. |

| Dependency | Exact selection | Source |
| --- | --- | --- |
| Solidity | `0.8.39` | [Compiler release](https://github.com/argotorg/solidity/releases/tag/v0.8.39) |
| OpenZeppelin Contracts | `5.7.0` | [Library release](https://github.com/OpenZeppelin/openzeppelin-contracts/releases/tag/v5.7.0) |
| Forge Standard Library | `1.17.0` | [forge-std release](https://github.com/foundry-rs/forge-std/releases/tag/v1.17.0) |
| React and React DOM | `19.3.1` each | [React release](https://github.com/react/react/releases/tag/v19.3.1), [React DOM manifest](https://raw.githubusercontent.com/react/react/v19.3.1/packages/react-dom/package.json) |
| TypeScript | `7.0.2` | [Published manifest](https://registry.npmjs.org/typescript/latest), [Vite React/TS template](https://raw.githubusercontent.com/vitejs/vite/v8.3.8/packages/create-vite/template-react-ts/package.json) |
| Vite | `8.3.8` | [Release manifest](https://raw.githubusercontent.com/vitejs/vite/v8.3.8/packages/vite/package.json) |
| Vite React plugin | `6.3.0` | [Release manifest](https://raw.githubusercontent.com/vitejs/vite-plugin-react/plugin-react%406.3.0/packages/plugin-react/package.json) |
| React and React DOM types | `19.3.0` each as template-derived pins to confirm at install | [Vite React/TS template](https://raw.githubusercontent.com/vitejs/vite/v8.3.8/packages/create-vite/template-react-ts/package.json) |
| wagmi | `3.7.11` | [Peer requirements](https://raw.githubusercontent.com/wevm/wagmi/wagmi%403.7.11/packages/react/package.json) |
| viem | `2.58.4` | [Release manifest](https://raw.githubusercontent.com/wevm/viem/viem%402.58.4/src/package.json) |
| TanStack React Query | `5.108.3` | [Release](https://github.com/TanStack/query/releases/tag/release-2026-11-22-2009), [React compatibility](https://tanstack.com/query/latest/docs/framework/react/installation) |

Vite and its React plugin require Node `^20.19.0 || >=22.12.0`. Wagmi declares React `>=18`, TypeScript `>=5.9.3`, viem `2.x`, and TanStack React Query `>=5.0.0`. The chosen direct versions satisfy those ranges. Solidity 0.8.39 satisfies the `^0.8.20` pragma on the planned OpenZeppelin ERC20, Ownable, SafeERC20, and ReentrancyGuard modules. Full dependency resolution and builds will be checked as the packages are introduced.

Apply the compiler and contract library pins in Phase 03, the UI tooling and types in Phase 08, and the wallet libraries in Phase 09. Keep the Foundry dependencies at recorded Git revisions and commit the frontend npm lockfile when Git operations are authorized.

## Contract workspace

| Path | Purpose |
| --- | --- |
| `contracts/foundry.toml` | Pins the Solidity compiler and maps imports to the installed libraries. |
| `contracts/src/` and `contracts/script/` | Application contracts and deployment scripts as those phases introduce them. |
| `contracts/test/Setup.t.sol` | Checks that Foundry resolves and uses both pinned libraries. |
| `contracts/lib/` | Git submodules for forge-std and OpenZeppelin. |

The forge-std `v1.17.0` pin is `f3dae6e6ee381f25eb6a246f7da9b85c91a68219`. The OpenZeppelin `v5.7.0` pin is `cab19933c33c2ad1d4c7a84864a3601dddfd16f3`.

From the repository root, run:

```powershell
git submodule status
forge build --root contracts
forge test --root contracts
forge fmt --root contracts --check
```

In a fresh checkout after the submodule pins are committed, run `git submodule update --init` first. Forge downloads the pinned compiler when it is missing. Build output, caches, and local `.env` files are excluded by the root `.gitignore`.

## Phase 04 exercise

[LearningCounter.sol](contracts/test/helpers/LearningCounter.sol) stores one count per address. `increment()` increases the caller's count, and the public mapping gives Solidity a `counts(address)` getter. The example lives under `contracts/test/` for local exercises.

Run the caller isolation test from the repository root:

```powershell
forge test --root contracts --match-test test_CallerCountsStaySeparate -vvvv
```

In [LearningCounter.t.sol](contracts/test/LearningCounter.t.sol), add a third caller to the isolation test. Predict all three counts before running it again. Each `vm.prank(address)` sets `msg.sender` for the next call.

## Phase 05 test token

[MockERC20.sol](contracts/src/MockERC20.sol) takes a name, symbol, and initial owner. Each instance starts with zero supply and uses OpenZeppelin's 18 decimals, transfers, and allowances. The owner can call `mint(to, amount)` to increase the recipient's balance and total supply. Phase 06 will use this constructor to deploy STK and RWD separately on Anvil.

Run the delegated transfer exercise from the repository root:

```powershell
forge test --root contracts --match-test test_TransferFromUsesAllowanceAndMovesBalance -vvvv
```

In [MockERC20.t.sol](contracts/test/MockERC20.t.sol), trace Alice's approval and the spender's transfer. Alice starts with 10 STK and approves 4 STK. Predict Alice's balance, Bob's balance, and the remaining allowance after the spender transfers 3 STK to Bob. In these tests, `1 ether` is Solidity shorthand for `10**18` base units, used here to represent one 18-decimal token.

## Phase 06 local deployment

Anvil exposes a local blockchain through an RPC URL. For a fresh deployment, start a disposable node in one PowerShell terminal:

```powershell
anvil --host 127.0.0.1 --port 8545 --chain-id 31337 --quiet
```

In a second terminal, from the repository root:

```powershell
$env:NO_PROXY = '127.0.0.1,localhost'
.\contracts\script\DeployLocal.ps1 -Port 8545
```

The helper checks the node and chain ID, then uses Anvil's first unlocked account to broadcast two contract creations. This disposable account pays gas in local test ETH and owns both tokens. The Solidity script supplies a different name and symbol to each constructor. A receipt records whether the transaction succeeded, which contract address was created, and how much gas it used.

The helper checks the receipts, runtime code, token metadata, owner, and zero initial supplies before replacing the JSON record. Running it again deploys another pair. Restarting an in-memory node clears its state. Use a fresh node on another port to repeat the exercise and expect the record to describe the most recent verified run.

To inspect the existing deployment without creating another one:

```powershell
$rpc = 'http://127.0.0.1:8545'
$deployment = Get-Content deployments/31337.json -Raw | ConvertFrom-Json
cast chain-id --rpc-url $rpc
cast receipt $deployment.tokens.STK.transactionHash --rpc-url $rpc
cast call $deployment.tokens.RWD.address 'symbol()(string)' --rpc-url $rpc
```

Keep Anvil bound to loopback. Use its unlocked development accounts only on disposable local chains.

## Phase 07 — Follow STK with Cast

On the verified local chain, account 0 owns the tokens, account 1 is Alice, and account 2 is Bob. The owner mints 10 STK to Alice. Alice sends Bob 2 STK and approves him to spend 3 STK. Bob then uses `transferFrom` to move 1 STK from Alice to himself. The units passed to Cast are integers: one STK is 10^18 base units.

### Manual walkthrough in PowerShell

Open PowerShell in the project and check the disposable local node. The expected results are chain ID `31337` and a client string containing `anvil`.

```powershell
Set-Location 'E:\FY2\Staking'
$env:NO_PROXY = '127.0.0.1,localhost'
$rpc = 'http://127.0.0.1:8545'
cast chain-id --rpc-url $rpc
cast rpc web3_clientVersion --rpc-url $rpc
```

If the connection is refused, open a second terminal and run `anvil --host 127.0.0.1 --port 8545 --chain-id 31337 --quiet`. Leave that terminal running. Back in the project terminal, run `.\contracts\script\DeployLocal.ps1` once on the fresh chain, then repeat the two checks above.

Read the public STK address and choose the local accounts. Account 0 owns the token, account 1 plays Alice, and account 2 plays Bob. Check that the code starts with `0x` followed by bytes, the symbol is STK, and the reported owner matches account 0. If any check fails, stop and verify the deployment before sending.

```powershell
$d = Get-Content deployments/31337.json -Raw | ConvertFrom-Json
$stk = $d.tokens.STK.address
$accounts = cast rpc eth_accounts --rpc-url $rpc | ConvertFrom-Json
$owner, $alice, $bob = $accounts[0..2]
cast code $stk --rpc-url $rpc
cast call $stk 'symbol()(string)' --rpc-url $rpc
cast call $stk 'owner()(address)' --rpc-url $rpc
$owner
```

Take a starting snapshot, then repeat these four reads after **each** send. Cast returns token amounts in base units. For this 18-decimal token, `1000000000000000000` means 1 STK.

```powershell
cast call $stk 'balanceOf(address)(uint256)' $alice --rpc-url $rpc
cast call $stk 'balanceOf(address)(uint256)' $bob --rpc-url $rpc
cast call $stk 'allowance(address,address)(uint256)' $alice $bob --rpc-url $rpc
cast call $stk 'totalSupply()(uint256)' --rpc-url $rpc
```

Run **one transaction at a time**. Wait for a successful receipt (`status 1`) before continuing. Each send changes local chain state, including on a repeat run. The `--from` address is the caller. With `--unlocked`, the local Anvil node signs for that account.

```powershell
# 1. Owner mints 10 STK. Alice's balance and total supply each increase by 10.
cast send $stk 'mint(address,uint256)' $alice (cast to-wei 10) --from $owner --unlocked --rpc-url $rpc

# 2. Alice sends 2 STK to Bob. Check both balances.
cast send $stk 'transfer(address,uint256)' $bob (cast to-wei 2) --from $alice --unlocked --rpc-url $rpc

# 3. Alice sets Bob's allowance to 3 STK. Check allowance and both balances.
cast send $stk 'approve(address,uint256)' $bob (cast to-wei 3) --from $alice --unlocked --rpc-url $rpc

# 4. Bob spends 1 of Alice's STK and receives it himself. Allowance falls to 2.
cast send $stk 'transferFrom(address,address,uint256)' $alice $bob (cast to-wei 1) --from $bob --unlocked --rpc-url $rpc
```

Finally, simulate Bob trying to spend 3 STK. This read-only simulation should revert with `ERC20InsufficientAllowance` (selector `0xfb8f41b2`). Repeat the four reads to see that the simulation preserved the final state.

```powershell
cast call $stk 'transferFrom(address,address,uint256)(bool)' $alice $bob (cast to-wei 3) --from $bob --rpc-url $rpc
```

**Inspect the result.** Run these reads from the repository root in PowerShell while the Phase 07 node is running:

```powershell
$rpc = 'http://127.0.0.1:8545'
$d = Get-Content deployments/31337.json -Raw | ConvertFrom-Json
$accounts = cast rpc eth_accounts --rpc-url $rpc | ConvertFrom-Json
cast call $d.tokens.STK.address 'balanceOf(address)(uint256)' $accounts[1] --rpc-url $rpc
cast call $d.tokens.STK.address 'balanceOf(address)(uint256)' $accounts[2] --rpc-url $rpc
cast call $d.tokens.STK.address 'allowance(address,address)(uint256)' $accounts[1] $accounts[2] --rpc-url $rpc
```

**Replay the exercise.** Each replay mints another 10 local STK and performs four transactions. For the original zero baseline use the fresh deployment procedure above. Use PowerShell 7. The checks below compare each change with the observed starting state.

<details>
<summary>PowerShell commands and receipt checks</summary>

```powershell
$ErrorActionPreference = 'Stop'
$env:NO_PROXY = '127.0.0.1,localhost'
$rpc = 'http://127.0.0.1:8545'
function Invoke-Cast {
    $result = & cast @args --rpc-url $rpc
    if ($LASTEXITCODE -ne 0) { throw "Cast failed during $($args[0]). Inspect the last receipt before retrying." }
    ($result -join "`n").Trim()
}
$d = Get-Content deployments/31337.json -Raw | ConvertFrom-Json
if ((Invoke-Cast chain-id) -ne '31337' -or $d.chainId -ne 31337 -or (Invoke-Cast rpc web3_clientVersion) -notmatch 'anvil') { throw 'Expected local Anvil.' }
$accounts = (Invoke-Cast rpc eth_accounts) | ConvertFrom-Json
$owner, $alice, $bob = $accounts[0..2]
if ($owner -ne $d.owner) { throw 'Unexpected token owner.' }
foreach ($symbol in 'STK','RWD') {
    $token = $d.tokens.$symbol
    $receipt = (Invoke-Cast receipt $token.transactionHash --json) | ConvertFrom-Json
    if ($receipt.status -ne '0x1' -or $receipt.blockHash -ne $token.blockHash -or $receipt.contractAddress -ne $token.address -or
        (Invoke-Cast code $token.address) -notmatch '^0x[0-9a-fA-F]{2,}$' -or
        (Invoke-Cast call $token.address 'owner()(address)') -ne $owner -or
        (Invoke-Cast call $token.address 'symbol()(string)').Trim('"') -cne $symbol) { throw "Deployment mismatch for $symbol." }
}
$stk = $d.tokens.STK.address
function Read-Amount {
    $raw = Invoke-Cast call $stk @args
    [bigint]::Parse(($raw -split '\s+')[0])
}
function Read-State {
    @(Read-Amount 'balanceOf(address)(uint256)' $alice
      Read-Amount 'balanceOf(address)(uint256)' $bob
      Read-Amount 'allowance(address,address)(uint256)' $alice $bob
      Read-Amount 'totalSupply()(uint256)')
}
function Send-Token($sender, $signature, $arguments) {
    $receipt = (Invoke-Cast send --unlocked --from $sender $stk $signature @arguments --json) | ConvertFrom-Json
    if ($receipt.status -ne '0x1' -or $receipt.from -ne $sender -or $receipt.to -ne $stk) { throw 'Unexpected receipt.' }
    Write-Host "$signature  $($receipt.transactionHash)"
}
function Check-State($expected) {
    $actual = Read-State
    if (($actual -join ',') -ne ($expected -join ',')) { throw "Unexpected token state: $actual" }
    Write-Host "Alice, Bob, allowance, supply (base units): $actual"
}
$unit = [bigint]::Pow(10,18)
$a, $b, $allowance, $supply = Read-State
Write-Host "Initial state: $a $b $allowance $supply"
Send-Token $owner 'mint(address,uint256)' @($alice, (10*$unit))
Check-State @(($a+10*$unit), $b, $allowance, ($supply+10*$unit))
Send-Token $alice 'transfer(address,uint256)' @($bob, (2*$unit))
Check-State @(($a+8*$unit), ($b+2*$unit), $allowance, ($supply+10*$unit))
Send-Token $alice 'approve(address,uint256)' @($bob, (3*$unit))
Check-State @(($a+8*$unit), ($b+2*$unit), (3*$unit), ($supply+10*$unit))
Send-Token $bob 'transferFrom(address,address,uint256)' @($alice, $bob, $unit)
$final = @(($a+7*$unit), ($b+3*$unit), (2*$unit), ($supply+10*$unit))
Check-State $final
# eth_call simulates Bob attempting to spend 3 more STK. Capture the expected error.
$PSNativeCommandUseErrorActionPreference = $false
$failure = & cast call --from $bob $stk 'transferFrom(address,address,uint256)(bool)' $alice $bob (3*$unit) --rpc-url $rpc 2>&1
$exitCode = $LASTEXITCODE
if ($exitCode -eq 0 -or ($failure -join ' ') -notmatch 'ERC20InsufficientAllowance|fb8f41b2') { throw "Unexpected simulation result: $failure" }
Write-Host "Expected insufficient allowance: $failure"
Check-State $final
```

</details>

## Phase 12 learning exercise

Run `forge test --root contracts --match-test test_PartialAndFullWithdrawal -vvv` from the repository root. Trace Alice's 5 STK deposit, her 2 STK withdrawal, and her final 3 STK withdrawal through the assertions. Then open [StakingPool.sol](contracts/src/StakingPool.sol) and follow the per-user deposit, the total, and each token transfer.

The [pool deployment record](deployments/31337-pool.json) is for the disposable node on port 8553. While it is running, read back the final state from the repository root in PowerShell.

```powershell
$d = Get-Content deployments/31337-pool.json -Raw | ConvertFrom-Json
$accounts = cast rpc eth_accounts --rpc-url $d.rpcUrl | ConvertFrom-Json
cast receipt $d.transactionHash --rpc-url $d.rpcUrl
cast call $d.address 'deposits(address)(uint256)' $accounts[1] --rpc-url $d.rpcUrl
cast call $d.address 'totalDeposits()(uint256)' --rpc-url $d.rpcUrl
```

The two deposit reads were both `3000000000000000000` base units, or 3 STK. A fresh in-memory node needs a fresh deployment and receipt verification.

## Phase 13 learning exercise

Start the frontend with `npm.cmd run dev` from `frontend/`. Set your local test wallet to chain ID 31337 and the RPC URL in [the pool record](deployments/31337-pool.json). The dashboard uses the token and pool receipts from that same node. A fresh Anvil instance needs new deployments and an updated record with both receipt block hashes, even if it produces the same addresses.

With an unused local test account funded with 10 STK, enter 5, approve the pool, and wait for confirmation. Watch the allowance rise to 5 while the wallet still holds 10. Stake 5 and watch the wallet and allowance fall to 5 and 0. Withdraw 2 and check that the wallet holds 7 and your deposit is 3. For an account with an existing deposit or allowance, compare changes against its starting values.

Read [PoolDashboard.tsx](frontend/src/PoolDashboard.tsx) in this order. Start with the button conditions, follow `submit()` through simulation and wallet submission, then follow `confirm()` through the receipt and refreshed query. In [pool.ts](frontend/src/pool.ts), find the four reads that supply the dashboard. Check the latest values independently using the Phase 12 Cast exercise with your connected account.

## Phase 14 learning exercise

Run the staggered deposit test from the repository root.

```powershell
forge test --root contracts --match-test test_StaggeredDepositsAndPartialWithdrawal -vvv
```

Alice stakes 5 STK at the start. Bob stakes 5 STK 100 seconds later. At 200 seconds, Alice has earned 150 RWD and Bob has earned 50 RWD. Trace `vm.warp` in the test to see which interval each assertion checks. Then follow `rewardPerToken()`, `earned()`, and `_checkpoint()` in [StakingPool.sol](contracts/src/StakingPool.sol).

The reward-enabled pool uses separate STK and RWD balances. Fund the contract with RWD before calling `activate(budget, duration)` as the owner. The contract divides the budget in base units by the duration in seconds. New stakes stop at expiration. Withdrawals and claims remain available.

## Phase 15 learning exercise

Connect a disposable test wallet to the Anvil RPC in [the dashboard deployment record](deployments/31337-rewards-active.json), chain ID 31337. Start the frontend as described above. The Phase 14 record refers to a separate, expired schedule.

Approve and stake STK while the schedule is active. Compare **Earned rewards** with `cast call` using `earned(address)(uint256)` and your public address. Let another block be mined and compare again. Anvil's block timestamp drives accrual, so waiting without a new block may leave the display unchanged. Claim and compare **Earned rewards** and **RWD wallet balance** after confirmation. A later block can accrue new rewards if your stake and the schedule are still active.

In [pool.ts](frontend/src/pool.ts), find the earned and wallet balance reads. In [PoolDashboard.tsx](frontend/src/PoolDashboard.tsx), follow the Claim branch, then the receipt and query refresh.

## Phase 16 learning exercise

Use the local reward dashboard with a disposable wallet. Enter a stake amount before approval and read the reason next to **Stake**. Try approving and decline the wallet prompt. Then approve the same amount and wait for the receipt. Compare the action name and transaction status between the two attempts.

In [PoolDashboard.tsx](frontend/src/PoolDashboard.tsx), follow `blocked()` for action validation and `confirm()` for receipts and replacements. If a confirmed transaction is followed by a refresh error, **Refresh pool data** retries the read. **Check receipt** is available when a submitted transaction's outcome is still unknown.

## Phase 17 learning exercise

Open [StakingPoolInvariant.t.sol](contracts/test/StakingPoolInvariant.t.sol). Start with the four assertions in `invariant_PrincipalAndRewardsStayCovered()`, then read the actions that change balances or advance time.

```powershell
$env:FOUNDRY_INVARIANT_RUNS = '128'
$env:FOUNDRY_INVARIANT_DEPTH = '64'
$env:FOUNDRY_INVARIANT_FAIL_ON_REVERT = 'true'
forge test --root contracts --match-contract StakingPoolInvariantTest --fuzz-seed 0x17
```

Compare these generated sequences with the fixed Phase 12 test. A direct transfer increases pool holdings without creating a deposit, so the coverage assertion uses greater than or equal.

## Phase 18 Sepolia preview

Use a dedicated wallet funded with Sepolia test ETH. The preview needs only its **public address** and an approved Sepolia RPC endpoint. Keep the endpoint in your local terminal environment if it contains a provider credential. Keep any wallet key or recovery phrase in your wallet.

Run the preview from the repository root after approving access to the selected RPC. Set `SEPOLIA_RPC_URL` in the local terminal first.

```powershell
$deployer = Read-Host 'Dedicated Sepolia public address'
& .\contracts\script\PreviewSepolia.ps1 -Deployer $deployer
```

The proposed exercise uses 604,800 RWD over 604,800 seconds, or 1 RWD per second for seven days. The helper checks chain ID 11155111, reads the deployer balance, and simulates STK creation, RWD creation, pool creation, RWD funding and schedule activation. Compare the estimated fee with the deployer balance. Treat the preview's addresses as tentative until the receipts verify them. The helper never broadcasts.

Before a later broadcast, record the exact source and artifact inputs, public deployer address, estimated fee, budget, duration and target chain for separate approval. Use a dedicated test wallet for signing. If a broadcast stops partway, inspect receipts and the sender's nonce before deciding what to do next.

After a separately approved deployment, record chain ID, deployer, source commit, budget, duration, and a receipt entry for each contract with its address, transaction hash and block hash. Record the funding and activation transactions too. Verify successful receipts, runtime code, pool ownership and both token bindings before adding the record to the dashboard. Use a browser-safe RPC endpoint when configuring the frontend. Keep the Anvil record separate.

**Start learning here.** Compare the preview's sender, estimated gas and tentative addresses with the confirmed fields in the Phase 14 Anvil record. A preview shows what would happen. A receipt shows what was included and whether it succeeded.

## Read the current documents

In PowerShell:

```powershell
Set-Location -LiteralPath 'E:\FY2\Staking'
git --version
node --version
npm --version
forge --version
anvil --version
cast --version
Get-Content -LiteralPath '.\GOALS.md' -Encoding UTF8
Get-Content -LiteralPath '.\PLANS.md' -Encoding UTF8
```

These commands report tool versions and display the project plans. Application setup, development, test, and build commands will be added as they are verified.

## Working agreement

Plan -> explicit phase approval -> implementation -> verification and learning -> explicit acceptance. The next phase requires a separate instruction. The owner can invoke `P` to authorize the documented learning-commit/private-GitHub workflow; no such operation has occurred yet.

Never place private keys or seed phrases in project documents, frontend variables, or public artifacts. Keep wallet signing user-controlled and use only disposable local accounts or a separate testnet wallet.



### Use the Sepolia dashboard

The dashboard defaults to Ethereum Sepolia and reads the confirmed public deployment record in `deployments/11155111-rewards-active.json`. Run the Vite frontend and connect a dedicated test wallet on Sepolia. Transactions require Sepolia ETH for gas, and staking requires STK minted on Sepolia by the token owner. The deployment funded and activated a seven-day reward schedule. It did not distribute STK to visitors.

For the local Anvil demo, set `$env:VITE_STAKING_NETWORK = 'anvil'` in the PowerShell session before starting Vite. Restart Vite after changing this setting. Keep the Anvil save file local.
