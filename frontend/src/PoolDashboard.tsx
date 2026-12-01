import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { BaseError, UserRejectedRequestError, createPublicClient, custom, formatUnits, isAddressEqual, maxUint256, parseUnits, type Address, type EIP1193Provider, type Hash } from 'viem'
import { useConnection, usePublicClient, useWriteContract } from 'wagmi'
import deployment from '../../deployments/31337-rewards-active.json'
import { readPool } from './pool'
import { anvil } from './wallet'

type Action = 'Approve' | 'Revoke' | 'Stake' | 'Withdraw' | 'Claim'
type Transaction = { owner: Address; action: Action; message: string; hash?: Hash; uncertain?: boolean }
type PoolData = Awaited<ReturnType<typeof readPool>>

function blocked(action: Action, current: PoolData, amount?: bigint) {
  if (action === 'Claim') return current.earned === 0n ? 'No RWD available to claim.' : undefined
  if (action === 'Revoke') return current.allowance === 0n ? 'No allowance to revoke.' : undefined
  if (action === 'Stake' && current.schedule !== 'Active') return 'Staking requires an active schedule.'
  if (!amount || amount >= maxUint256) return 'Enter a positive STK amount with up to 18 decimal places.'
  if (action === 'Withdraw') return amount > current.deposit ? 'Amount exceeds your deposit.' : undefined
  if (amount > current.balance) return 'Amount exceeds your wallet balance.'
  if (action === 'Approve' && current.allowance !== 0n) return 'Revoke the current allowance before setting a new one.'
  if (action === 'Stake' && amount > current.allowance) return 'Approve enough STK for the pool first.'
}

export default function PoolDashboard() {
  const { address, chainId, connector, isConnected } = useConnection()
  const client = usePublicClient({ chainId: anvil.id })
  const writer = useWriteContract()
  const cache = useQueryClient()
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [transaction, setTransaction] = useState<Transaction>()
  const lock = useRef(false)
  const ready = isConnected && chainId === anvil.id && !!address && !!client
  const state = useQuery({
    queryKey: ['pool', deployment.pool.blockHash, chainId, address],
    enabled: ready,
    queryFn: () => readPool(client!, address!),
    retry: false,
    refetchInterval: 5_000,
  })
  const amount = /^\d{1,78}(\.\d{1,18})?$/.test(input) ? parseUnits(input, 18) : undefined
  const valid = amount !== undefined && amount > 0n && amount < maxUint256
  const current = state.isSuccess ? state.data : undefined
  const displayed = ready ? state.data : undefined

  async function confirm(owner: Address, action: Action, hash: Hash) {
    if (!client) return
    let receipt
    let replacement: 'same' | 'cancelled' | 'different' | undefined
    try {
      receipt = await client.waitForTransactionReceipt({
        hash,
        timeout: 30_000,
        onReplaced: ({ reason, replacedTransaction, transaction }) => {
          replacement = reason === 'cancelled' ? 'cancelled'
            : replacedTransaction.to && transaction.to && isAddressEqual(replacedTransaction.to, transaction.to)
              && isAddressEqual(owner, transaction.from) && replacedTransaction.input === transaction.input
              && replacedTransaction.value === transaction.value ? 'same' : 'different'
        },
      })
    } catch {
      setTransaction({ owner, action, hash, uncertain: true, message: 'Submitted. Receipt unavailable. Check the receipt before trying again.' })
      return
    }
    const message = replacement === 'cancelled' ? 'Transaction cancelled.'
      : replacement === 'different' || (!replacement && receipt.transactionHash !== hash)
        ? 'A different transaction replaced this request.'
        : receipt.status === 'success' ? 'Transaction confirmed.' : 'Transaction reverted on-chain.'
    setTransaction({ owner, action, hash, message })
    await cache.invalidateQueries({ queryKey: ['pool'] })
  }

  async function submit(action: Action) {
    if (!ready || !client || !address || !connector || !current || blocked(action, current, amount) || lock.current || transaction?.uncertain) return
    lock.current = true
    setBusy(true)
    const owner = address
    const units = amount ?? 0n
    setTransaction({ owner, action, message: 'Checking transaction…' })
    try {
      const latest = await readPool(client, owner)
      const reason = blocked(action, latest, amount)
      if (reason) throw new Error(reason)
      const provider = await connector.getProvider() as EIP1193Provider
      const walletRpc = createPublicClient({ transport: custom(provider, { retryCount: 0 }) })
      const walletReceipt = await walletRpc.getTransactionReceipt({ hash: deployment.pool.transactionHash as Hash }).catch(() => undefined)
      if (walletReceipt?.blockHash !== deployment.pool.blockHash || await walletRpc.getChainId() !== anvil.id) {
        throw new Error('Set your wallet RPC to ' + deployment.rpcUrl)
      }
      const walletOptions = { chainId: anvil.id, connector }
      let hash: Hash
      if (action === 'Approve' || action === 'Revoke') {
        const call = { ...latest.token, account: owner, functionName: 'approve', args: [latest.pool.address, action === 'Revoke' ? 0n : units] } as const
        await client.simulateContract(call)
        setTransaction({ owner, action, message: 'Confirm in your wallet.' })
        hash = await writer.mutateAsync({ ...call, ...walletOptions })
      } else if (action === 'Claim') {
        const call = { ...latest.pool, account: owner, functionName: 'claim' } as const
        await client.simulateContract(call)
        setTransaction({ owner, action, message: 'Confirm in your wallet.' })
        hash = await writer.mutateAsync({ ...call, ...walletOptions })
      } else {
        const call = { ...latest.pool, account: owner, functionName: action === 'Stake' ? 'stake' : 'withdraw', args: [units] } as const
        await client.simulateContract(call)
        setTransaction({ owner, action, message: 'Confirm in your wallet.' })
        hash = await writer.mutateAsync({ ...call, ...walletOptions })
      }
      setTransaction({ owner, action, hash, message: 'Submitted. Waiting for confirmation…' })
      await confirm(owner, action, hash)
    } catch (error) {
      const rejected = error instanceof BaseError && error.walk(cause => cause instanceof UserRejectedRequestError) instanceof UserRejectedRequestError
      setTransaction({ owner, action, message: rejected ? 'Request declined.' : error instanceof BaseError ? error.shortMessage : error instanceof Error ? error.message : 'Transaction request failed.' })
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  const status = transaction && <p role="status">{transaction.action} ({transaction.owner.slice(0, 6)}…{transaction.owner.slice(-4)}). {transaction.message} {transaction.hash && <code>{transaction.hash}</code>}</p>

  if (!ready) return <><p>{isConnected ? 'Switch to Local Anvil.' : 'Connect your wallet to stake STK.'}</p>{status}</>

  const actions = [
    ['Approve', 'Approve STK'], ['Revoke', 'Revoke allowance'], ['Stake', 'Stake'],
    ['Withdraw', 'Withdraw'], ['Claim', 'Claim RWD'],
  ] as const
  return <section className="entry allowance">
    <h2>Staking pool</h2>
    <p>Pool <code>{deployment.pool.address}</code></p>
    <p>Wallet RPC <code>{deployment.rpcUrl}</code></p>
    {state.isError && <p role="status">{displayed ? 'Refresh failed. Values below are stale.' : 'Pool data unavailable. Check Anvil and the deployment record.'} Retry the pool data read.</p>}
    {displayed ? <dl>
      <dt>Wallet balance</dt><dd>{formatUnits(displayed.balance, 18)} STK</dd>
      <dt>Pool allowance</dt><dd>{formatUnits(displayed.allowance, 18)} STK</dd>
      <dt>Your deposit</dt><dd>{formatUnits(displayed.deposit, 18)} STK</dd>
      <dt>Total deposits</dt><dd>{formatUnits(displayed.total, 18)} STK</dd>
      <dt>Earned rewards</dt><dd>{formatUnits(displayed.earned, 18)} RWD</dd>
      <dt>RWD wallet balance</dt><dd>{formatUnits(displayed.rewardBalance, 18)} RWD</dd>
      <dt>Schedule</dt><dd>{displayed.schedule}</dd>
      <dt>Reward rate</dt><dd>{formatUnits(displayed.rate, 18)} RWD/s</dd>
      <dt>Ends at</dt><dd>{displayed.endsAt ? (displayed.endsAt <= 8_640_000_000_000n ? new Date(Number(displayed.endsAt) * 1000).toISOString() : 'Unix second ' + displayed.endsAt) : '—'}</dd>
    </dl> : !state.isError && <p role="status">Reading pool data…</p>}
    <button disabled={state.isFetching} onClick={() => void state.refetch()}>Refresh pool data</button>
    <label htmlFor="pool-amount">Amount in STK</label>
    <div className="field"><input id="pool-amount" inputMode="decimal" aria-invalid={!!input && !valid} value={input} onChange={event => setInput(event.target.value)} /></div>
    {input && !valid && <p>Enter a positive finite amount with up to 18 decimal places.</p>}
    <div className="pool-actions">
      {actions.map(([action, label]) => {
        const reason = current && blocked(action, current, amount)
        const showReason = reason && (valid || action === 'Claim' || action === 'Revoke' || (action === 'Stake' && current?.schedule !== 'Active'))
        return <div key={action}>
          <button aria-describedby={showReason ? `reason-${action}` : undefined} disabled={!current || busy || transaction?.uncertain || !!reason} onClick={() => void submit(action)}>{label}</button>
          {showReason && <small id={`reason-${action}`}>{reason}</small>}
        </div>
      })}
    </div>
    {status}
    {transaction?.uncertain && transaction.hash && <button disabled={busy} onClick={async () => {
      if (lock.current || !transaction.hash) return
      lock.current = true
      setBusy(true)
      setTransaction({ ...transaction, message: 'Submitted. Checking receipt…' })
      try { await confirm(transaction.owner, transaction.action, transaction.hash) } finally { lock.current = false; setBusy(false) }
    }}>Check receipt</button>}
  </section>
}
