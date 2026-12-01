# SimpleStake: phased plan

## Current status

- Phase 00: specification delivered; separate explicit phase acceptance is not recorded.
- Phase 01: five documents created and verified; owner learning review and phase acceptance pending.
- Phase 02: accepted by the owner; learning review pending.
- Phase 03: accepted by the owner; learning review pending.
- Phase 04: accepted by the owner; learning review pending.
- Phase 05: accepted by the owner. Learning review remains open.
- Phase 06: accepted by the owner. Learning review remains open.
- Phase 07: accepted by the owner. Learning review remains open.
- Phase 08: accepted by the owner. Frontend build and browser checks passed.
- Phase 09: wallet controls implemented; production build reverified. Browser-extension verification remains pending.
- Phase 10: implemented after owner approval to proceed with Phase 09 browser checks open. Local balance verification passed. Accepted by the owner on 2026-11-26. Learning review pending.
- Phase 11 implementation restored at the owner's request. The frontend build passed. Learning review remains open.
- Phase 12 implemented and verified on disposable Anvil. Accepted on 2026-11-27. Learning review pending.
- Phase 13 implemented and verified on Anvil with a simulated wallet. Accepted on 2026-11-28. Learning review pending.
- Phase 14 implemented and verified on disposable Anvil. Accepted on 2026-11-28. Learning review pending.
- Phase 15 implemented and verified on Anvil with a simulated wallet. Accepted by the owner. Learning review pending.
- Phase 16 implemented and verified on local Anvil with a simulated wallet. Accepted by the owner. Learning review pending.
- Phase 17 defensive verification completed. Accepted on 2026-11-30. Learning review pending.
- Phase 18 preparation and loopback rehearsal completed. Public Sepolia preview and separate broadcast approval are pending.
- Phase 19 local handoff documented and rehearsed. Accepted on 2026-11-30. Learning responses pending.
- Learning understanding: not yet verified through the owner's answers.

The owner explicitly requested Phase 01 planning and approved its implementation. This authorizes the present document work; it does not retroactively establish Phase 00 acceptance or authorize future phases.

## Phase 10 implementation plan

Display the connected account's STK balance beside the stake draft. Reuse the existing wagmi client and local Anvil transport. MetaMask supplies the account address. The balance read requires no signature.

1. Add a frontend token configuration that imports the STK address from `deployments/31337.json` and a typed ERC-20 read ABI. Check the ABI against the compiled MockERC20 interface. Validate the RPC chain ID, address, deployment receipt and block hash, deployed code, symbol and decimals before displaying a balance.
2. Add a wallet balance component to `frontend/src/App.tsx`. Read `balanceOf(account)` through wagmi, keep the result as `bigint`, and format it with viem's `formatUnits`. Key reads by chain, token and account so switching accounts never shows the previous account's balance.
3. Display distinct disconnected, wrong-network, loading, successful and unavailable states. A successful zero read displays 0 STK. A failed read offers a retry.
4. Compare the UI against Cast on the same deployment for an empty account and a funded account with a fractional balance. Check one base unit, account and network changes, unavailable RPC and stale deployment metadata. Run the frontend production build and record the observed results in LEARNING_LOG.md.

## Phase 11 implementation plan

Add an STK allowance panel to App.tsx. Reuse the Phase 10 deployment checks in stk.ts. Configure the disposable Phase 07 Bob account as the fixed local spender and show its full address before signing. Verify the address against the local fixture. Show the connected owner's current allowance for this spender.

Parse the requested STK amount into exact base units, reject invalid input, and allow zero for revocation. Require revocation before replacing a nonzero allowance with another nonzero value. On a verified local deployment, simulate approve(spender, amount), request the wallet signature, track the hash and receipt, then refresh allowance. Associate pending results with their original account and chain. Show a read retry if refresh fails after confirmation.

Verify a finite approval and revocation against Cast, including unchanged wallet balances. Check invalid amounts, wrong network, rejection, revert and refresh failure. Run the frontend build and record observed results.

## Phase 12 implementation plan

Build a principal-only pool for the local STK token. In `contracts/src/StakingPool.sol`, bind the pool to one STK address at deployment. Expose `stake(amount)`, `withdraw(amount)`, per-user deposits, total deposits, and events. Reject zero amounts and withdrawals larger than the caller's deposit. Use SafeERC20, ReentrancyGuard, and checks-effects-interactions. Support standard STK and require pool holdings to cover recorded deposits, including when someone transfers extra STK directly to the pool.

Add Foundry tests for partial and full withdrawals, separate user balances, insufficient allowance, zero amounts, over-withdrawals, and accounting after failed transfers. Deploy against verified STK on disposable Anvil using a dedicated script. Verify deployed bytecode and token binding, then exercise approve, stake, and withdraw with Cast. Keep the pool's public deployment details available for Phase 13.

Start learning with the Cast exercise. Follow 5 STK from the test wallet into the pool, withdraw 2 STK, and compare the wallet balance, user deposit, and total deposits. Then trace the same flow through the two Solidity functions and their Foundry tests. Dashboard integration belongs to Phase 13 and reward accounting belongs to Phase 14.

## Phase 13 implementation plan

Connect the dashboard to the principal-only pool. Record the STK and pool deployments from one local Anvil instance and point the frontend and wallet at that same RPC. Verify both receipts and deployed code, chain ID and the pool's staking token before enabling writes. The Phase 12 rehearsal used port 8553 and the current frontend uses 8545.

Replace Bob's demo with approval to the verified pool address. Display wallet STK, pool allowance, personal deposit and total deposits. Read exact base units with bigint. Validate amounts, balances and allowance, simulate each write, and keep approval, stake and withdrawal as separate wallet actions. Check receipts before refreshing affected reads. Preserve confirmed results if refresh fails and let the user retry the read.

Verify the full lifecycle on disposable Anvil against Cast, including wallet rejection, insufficient allowance, invalid withdrawal, wrong network and refresh failure. Run the frontend build and Foundry regression tests. Start learning by approving 5 STK to the pool, staking 5, then withdrawing 2. Compare all four displayed values after each receipt.

## Phase 14 implementation plan

Extend StakingPool.sol with separate immutable STK and RWD addresses, an explicit owner, and a single pre-funded schedule. The owner activates it with a budget in RWD base units and a duration in seconds. Require sufficient RWD holdings, a positive duration that fits the timestamp range, and a nonzero integer reward rate. Bound the budget to uint128 so the full schedule emission multiplied by 1e18 fits uint256. Use 1,000 RWD over 1,000 seconds for the local exercise.

Use a global reward-per-token accumulator scaled by 1e18. For elapsed time through the earlier of now or expiration, add floor(elapsed seconds × reward rate × 1e18 / total deposits) when deposits are nonzero. Advance the checkpoint during empty intervals too. Each user's earned amount increases by floor(user deposit × accumulator change / 1e18), using Math.mulDiv. Checkpoint before stake, withdrawal and claim. Stakes require an active schedule. Withdrawals and claims remain available after expiration. Clear claimable rewards before transferring RWD. Leave unused emissions and rounding leftovers in the pool.

Update the pool deployment script and Foundry fixtures. Test funding and owner checks, repeated activation, invalid duration and rate, empty intervals, staggered deposits, partial withdrawals, rounding, repeated claims, expiration boundaries, and principal and reward coverage. Deploy and exercise both tokens and the reward pool on a fresh disposable Anvil instance. Record public deployment evidence separately from the Phase 13 dashboard configuration for Phase 15 integration.

Start learning with two equal stakes. Alice stakes at activation. Bob joins 100 seconds later. At 1 RWD per second, after another 100 seconds Alice has earned 150 RWD and Bob has earned 50 RWD. Follow that example in a Foundry test before reading the accumulator implementation.

## Phase 15 implementation plan

Point the dashboard and wallet at one fresh local deployment with an active pre-funded schedule. Update wallet.ts, pool.ts and PoolDashboard.tsx. Verify the STK, RWD and pool receipts and deployed code, both pool token bindings and the read/write ABI against compiled artifacts. Keep the expired Phase 14 deployment as verification evidence.

Read earned RWD, reward rate and expiration alongside the Phase 13 values. Use the latest chain block timestamp to determine whether staking is open. Support periodic reads and manual refresh. Show Claim RWD when the connected account has a positive earned amount. Simulate claim, request the wallet signature, check the receipt and refresh the pool and RWD wallet reads. Keep withdrawal and claim available after expiration where applicable.

Verify locally with controlled Anvil time and Cast comparisons. Check earned growth, claim payout and refreshed reads, zero earned, rejected signatures, and withdrawal and claim after expiration. Run the frontend build and Foundry regression suite.

Start learning by staking with one test wallet and comparing its earned RWD before and after an Anvil block is mined at a later timestamp. Claim, compare the earned amount and RWD wallet balance, then trace earned() and claim() from the UI to the contract.

## Phase 16 implementation plan

Improve dashboard feedback in PoolDashboard.tsx and related styles. Give each action its own validation for amount, balance, allowance, deposit, schedule and rewards. Explain wrong-network, unavailable deployment and read errors in plain language. Keep the existing contract and local deployment.

Represent wallet request, declined signature, submitted hash, pending or unavailable receipt, confirmed success and on-chain revert as distinct states. Keep the submitted hash associated with its original account and action. Prevent duplicate submissions while an outcome is unknown and offer a receipt check. Handle replaced or cancelled transactions without attributing unrelated successful receipts to the original action.

Keep confirmed transaction status visible if data refresh fails. Label stale values, disable actions that need fresh data, and offer a read-only retry. Verify the flow with Foundry regressions, the frontend build and a disposable Anvil browser run covering validation, rejection, pending receipts, reverts, successful writes and refresh recovery.

Start learning by following one stake from wallet prompt to receipt to refreshed balance. Then compare what the dashboard shows when the signature is declined, the transaction reverts, or only the refreshed read fails.

## Phase 17 verification plan

Add bounded Foundry fuzz tests and a stateful invariant suite for the supported STK and RWD tokens. Vary deposit amounts, account order and time, including schedule expiration. Across sequences of approvals, stakes, withdrawals, claims and time advances, check that the sum of tracked user deposits equals totalDeposits, pool STK covers totalDeposits, and RWD paid plus aggregate earned rewards stays within the scheduled emission. Check that the current RWD balance covers aggregate earned rewards. Record seeds, run counts and evidence of successful calls.

Review the contract trust assumptions, pinned dependencies and frontend wallet checks. Verify chain and deployment matching, stale-read handling and account-specific receipt state with defensive tests. Record findings and verification limits, including the remaining real MetaMask checks. Keep fixes scoped to confirmed issues and rerun the full Foundry suite and frontend build.

Start learning with the invariant that pool STK must always cover total deposits. Trace it through a stake, a partial withdrawal and a direct token transfer. Then compare the fixed unit test with the invariant suite, which checks the same rule after many generated action sequences.

## Phase 18 deployment plan

Prepare a Sepolia-specific runbook and dry-run tooling. Inspect the checked-out commit and remote divergence without changing the branch. Record the exact source and compiler inputs, review outstanding verification limits, and rerun contract and frontend checks. Keep existing Anvil support. Prepare allowlisted Sepolia configuration and a separate public deployment record format. Use a dedicated test wallet with test ETH and keep signing credentials out of frontend variables, Git and chat.

Before any broadcast, verify the target chain, deployer, estimated cost, token names, reward budget and schedule duration. Simulate deployment and funding without broadcasting. Present the parameters and results for separate authorization. After authorization, deploy STK, RWD and the pool, verify all receipts, bytecode, token bindings and ownership, then fund and activate the schedule as approved. Check source verification where practical and test the dashboard against the verified record. Public hosting is a separate action if needed.

Start learning by comparing a dry-run result with an Anvil deployment receipt. Locate the chain ID, sender, contract address and gas estimate. Then trace how a verified deployment record determines the contracts the dashboard reads and writes.

## Phase 19 handoff plan

Document the verified local application. Consolidate the README setup steps for pinned dependencies, fresh Anvil deployment, test token funding, schedule activation and frontend startup. Rehearse the instructions on a disposable node and record the contract and frontend checks. Include troubleshooting for wrong RPC, stale deployment receipts and failed balance refreshes.

Add an architecture walkthrough from the dashboard through wagmi, viem and RPC to the pool and tokens. Trace one stake and one reward claim from user action to receipt and refreshed data. Summarize reusable patterns for the next project. Record remaining verification gaps, including real MetaMask, independent review and public Sepolia. Phase 18 remains open with its own broadcast approval.

Start learning by running the local workflow once, then explain where balances live, who signs writes, and what the receipt proves. Record learning responses only after the owner provides them.

## Workflow

For each phase: inspect context -> plan -> explicit plan approval -> implement only that phase -> verify -> hands-on learning -> completion report -> explicit acceptance -> separate instruction to plan the next phase. Follow [AGENTS.md](AGENTS.md).

Each phase depends on the preceding milestone. Do not silently skip or combine phases. Record acceptance separately from implementation status and learning status.

## Roadmap

| Phase | Scope and deliverable | Dependency | Acceptance evidence | Status |
| --- | --- | --- | --- | --- |
| 00 | Define goals, business rules, architecture, repository structure, and roadmap; planning only. | Project brief | Scope, data flow, policies, palette, and criteria documented in the phase response. | Delivered; acceptance unrecorded |
| 01 | Create AGENTS, GOALS, PLANS, LEARNING_LOG, and README. | Phase 00 specification and explicit Phase 01 approval | Five consistent documents, valid local links, accurate status, no fabricated results. | Documents verified; learning review/acceptance pending |
| 02 | Inspect environment; verify compatible stable versions against official documentation; install only approved missing tools. | Project context documents | Tool inventory, version/compatibility decisions, installation approvals, and observed results recorded. | Accepted; learning review pending |
| 03 | Initialize Git and Foundry; pin contract dependencies; explain structure. | Verified tools | Project compiles, dependencies are recorded, appropriate ignore rules prevent secrets/generated clutter entering Git. | Accepted; learning review pending |
| 04 | Create a minimal temporary Solidity learning example. | Foundry project | Compile/test; explain state, functions, storage, callers, transactions; isolate/remove example from final deployable application. | Accepted; learning review pending |
| 05 | Implement MockERC20 using OpenZeppelin. | Contract tooling and learning example | Tests cover metadata, balances, transfers, approvals, and owner-only mint authorization. | Accepted. Learning review open. |
| 06 | Start Anvil; reproducibly deploy STK and RWD. | Tested token | Deployment receipts, bytecode, chain ID, addresses, and repeatable script verified. | Verified on two fresh chains and accepted. |
| 07 | Interact with tokens using Cast. | Local token deployment | Four successful receipts, balances, supply, allowance, and above-allowance simulation verified. | Accepted |
| 08 | Initialize React, TypeScript, Vite, and plain CSS. | Local contract interaction milestone | Minimal frontend runs/builds; explain components, props, state, and events; introduce palette. | Accepted |
| 09 | Configure wagmi, viem, TanStack Query, and MetaMask. | Frontend scaffold | Connection, disconnection, account changes, network changes, and wrong-network behavior checked. | Build verified; browser-extension verification pending |
| 10 | Import public deployment addresses and ABIs; display balances. | Wallet integration and deployment artifacts | Correct chain/address/ABI and bigint formatting verified against contract reads. | Accepted. Verified on Anvil with a simulated wallet in Edge. |
| 11 | Demonstrate approval to an explicitly identified local test spender. | Token reads and wallet integration | Confirm allowance changes and signing/confirmation states; clearly distinguish approval from staking. | Restored. Frontend build passed. |
| 12 | Implement principal-only StakingPool, tests, and local deployment. | Token/allowance fundamentals | Deposit/withdraw accounting, zero amounts, insufficient allowance, invalid withdrawals, and authorization cases tested. | Verified and accepted. |
| 13 | Integrate approval to the actual pool, stake, and withdrawal. | Principal-only pool and frontend | Complete local transaction lifecycle verified; displays refresh after successful receipts. | Verified locally and accepted. |
| 14 | Explain reward mathematics; implement pre-funded, one-time schedule and reward accounting; redeploy with fresh local state. | Verified principal-only flow | Time-based, multi-user, funding, zero-stake, rounding, repeated-claim, and schedule-boundary tests pass. | Verified and accepted. |
| 15 | Integrate earned rewards and claims. | Updated deployment and reward contract | Updated ABIs/addresses verified; earned display and claim behavior checked end to end. | Verified locally and accepted. |
| 16 | Improve validation, errors, and transaction/refresh states. | Complete staking/reward UI | Reject/revert/pending/success/refresh-failure cases checked without misreporting confirmed transactions. | Verified locally and accepted. |
| 17 | Review contracts, dependencies, and frontend security; add fuzz and invariant tests. | Integrated application | Principal coverage, reward funding/accounting, authorization, and adversarial behaviors investigated with recorded evidence and limits. | Verified within documented scope and accepted. |
| 18 | Prepare Sepolia deployment, then deploy only after separate explicit approval. | Security review and deployment approval | Test funds only; verify chain IDs, bytecode, addresses, frontend configuration, and source verification where practical. | Loopback preview verified. Public preview and broadcast approval pending. |
| 19 | Complete documentation, architectural review, and knowledge assessment. | Previous milestones and deployment evidence | Reproducible instructions, known limitations, reusable patterns, and honest learning assessment recorded. | Local handoff verified and accepted. |

## Phase 01 approved scope

Create exactly five root Markdown files. Keep each document's purpose separate, link them locally, preserve the 20-phase sequence and confirmed palette, and record security/approval requirements plus the `P` shortcut. Do not initialize Git, install tools, scaffold code, or deploy.

### Acceptance checklist

- [x] Five documents exist and have been read back.
- [x] Relative Markdown links resolve.
- [x] Roadmap contains phases 00-19 once each, in order.
- [x] Scope, policies, stack, and palette are consistent.
- [x] Phase gates, security requirements, and P authorization are recorded.
- [x] No unexecuted tests/commands, learning reflections, or acceptances are claimed.
- [x] Hands-on review exercise and conceptual questions provided in LEARNING_LOG.
- [ ] Owner learning responses reviewed; understanding recorded accurately.
- [ ] Owner explicitly accepts Phase 01.

## Phase 02 verification checklist

- [x] Git, Node.js, npm, Forge, Anvil, and Cast returned versions.
- [x] Record selected versions and check published compatibility constraints.
- [x] Record the proposed Node security patch and its approval status.
- [x] Record runnable version checks and limitations.
- [x] Apply contract pins and verify compiler download, imports, and build in Phase 03.
- [ ] Verify frontend package resolution and builds in the relevant frontend phases.
- [x] Record the owner's explicit Phase 02 acceptance.
- [ ] Review the owner's learning answers when provided.

## Phase 03 verification checklist

- [x] Root Git repository and nested Foundry workspace verified.
- [x] Both library tags resolved and recorded as local Git submodule pins.
- [x] Solidity 0.8.39 build, setup test, and formatting check passed.
- [x] Representative generated paths and local environment files matched the ignore rules.
- [x] Record the owner's explicit Phase 03 acceptance.
- [ ] Review learning responses when provided.

## Phase 04 verification checklist

- [x] Keep the example under the test tree, outside application source.
- [x] Observe the increment test fail against the stub before implementing storage writes.
- [x] Compile with Solidity 0.8.39 and pass all three learning tests plus the existing setup test.
- [x] Pass the formatting check and document the hands-on exercise.
- [x] Record the owner's explicit Phase 04 acceptance.
- [ ] Review learning responses when provided.

## Phase 05 verification checklist

- [x] Reuse the pinned OpenZeppelin ERC20 and Ownable implementations.
- [x] Observe the mint test fail against the stub before implementing minting.
- [x] Verify STK and RWD metadata and state isolation, owner-only minting, direct transfers, and delegated transfers within allowance.
- [x] Verify Solidity build, all tests, format, and lint checks.
- [x] Document the delegated transfer exercise.
- [x] Record the owner's explicit Phase 05 acceptance.
- [ ] Review learning responses when provided.

## Deferred decisions and concerns

- Phase 00 acceptance remains unrecorded; do not infer it from unanswered questions.
- Recheck the installed Node/npm pair before frontend setup. The planned Node security update needs separate installation approval.
- Determine exact contract interfaces in their implementation phases.
- Define reward arithmetic, precision, budget/duration validation, and funding checks in Phase 14 before coding.
- Select exact CSS colors during frontend development while preserving the confirmed ratio and readability.
- Local redeployments replace test state; synchronize public deployment data and frontend ABIs/addresses.
- Sepolia deployment requires its own explicit approval, independent of phase planning.

## Proposed eventual repository structure

```text
Staking/
  AGENTS.md
  GOALS.md
  PLANS.md
  LEARNING_LOG.md
  README.md
  .gitignore                 # Phase 03
  contracts/                # Phase 03 onward
    foundry.toml
    src/
    test/
    script/
    lib/
  deployments/              # Public deployment records when needed
  frontend/                 # Phase 08 onward
    package.json
    package-lock.json
    src/
```

This tree is a future layout, not a claim that these directories exist.
