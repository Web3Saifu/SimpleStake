import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { BaseError, UserRejectedRequestError, createPublicClient, custom, formatUnits, isAddressEqual, maxUint256, parseUnits, type Address, type EIP1193Provider, type Hash } from 'viem'
import { useConnection, usePublicClient, useWriteContract } from 'wagmi'
import { deployment, stakingChain } from './wallet'
import { readPool } from './pool'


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
  const client = usePublicClient({ chainId: stakingChain.id })
  const writer = useWriteContract()
  const cache = useQueryClient()
  const [input, setInput] = useState('')
  const [mode, setMode] = useState<'Stake' | 'Withdraw'>('Stake')
  const [busy, setBusy] = useState(false)
  const [transaction, setTransaction] = useState<Transaction>()
  const lock = useRef(false)
  const ready = isConnected && chainId === stakingChain.id && !!address && !!client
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
      if (walletReceipt?.blockHash !== deployment.pool.blockHash || await walletRpc.getChainId() !== stakingChain.id) {
        throw new Error('Set your wallet RPC to ' + deployment.rpcUrl)
      }
      const walletOptions = { chainId: stakingChain.id, connector }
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

  const action: Action = mode === 'Stake' && current?.schedule === 'Active' && amount && amount > current.allowance && current.allowance === 0n
    ? 'Approve' : mode
  const reason = current && blocked(action, current, amount)
  const limit = displayed && (mode === 'Stake' ? displayed.balance : displayed.deposit)
  const status = transaction && <div className="transaction" role="status">
    <strong>{transaction.action}</strong> · {transaction.message}
    {address && !isAddressEqual(address, transaction.owner) && <div>Wallet {transaction.owner.slice(0, 6)}…{transaction.owner.slice(-4)}</div>}
    {transaction.hash && <details><summary>Transaction hash</summary><code>{transaction.hash}</code></details>}
  </div>
  const receiptButton = transaction?.uncertain && transaction.hash && <button disabled={busy} onClick={async () => {
    if (lock.current || !transaction.hash) return
    lock.current = true
    setBusy(true)
    setTransaction({ ...transaction, message: 'Submitted. Checking receipt…' })
    try { await confirm(transaction.owner, transaction.action, transaction.hash) } finally { lock.current = false; setBusy(false) }
  }}>Check receipt</button>

  if (!ready) return <section className="entry disconnected">
    <h2>{isConnected ? 'Switch to ' + stakingChain.name : 'Connect your wallet'}</h2>
    <p>{isConnected ? 'Use the network switch at the top to open this staking pool.' : 'Connect MetaMask at the top to see your balance and start staking.'}</p>
    {status}{receiptButton}
  </section>

  return <>
    {displayed && <div className="metrics" aria-label="Your staking overview">
      <article><span>Wallet balance</span><strong>{formatUnits(displayed.balance, 18)} <small>STK</small></strong></article>
      <article><span>Your stake</span><strong>{formatUnits(displayed.deposit, 18)} <small>STK</small></strong></article>
      <article><span>Claimable rewards</span><strong>{formatUnits(displayed.earned, 18)} <small>RWD</small></strong></article>
    </div>}
    {state.isError && <p className="transaction" role="status">{displayed ? 'Refresh failed. Displayed values may be out of date.' : 'Pool data unavailable. Check the ' + stakingChain.name + ' connection.'}</p>}
    <div className="workspace">
      <section className="entry">
        <div className="mode-switch" role="group" aria-label="Staking action">
          {(['Stake', 'Withdraw'] as const).map(next => <button key={next} type="button" aria-pressed={mode === next}
            onClick={() => { if (mode !== next) { setMode(next); setInput('') } }}>{next}</button>)}
        </div>
        <label htmlFor="pool-amount">Amount</label>
        <div className="field">
          <input id="pool-amount" inputMode="decimal" placeholder="0.0" aria-describedby="amount-help"
            aria-invalid={!!input && !valid} value={input} onChange={event => setInput(event.target.value)} />
          <span>STK</span>
          <button type="button" disabled={!current || !limit} onClick={() => limit && setInput(formatUnits(limit, 18))}>Max</button>
        </div>
        <div className="available">{mode === 'Stake' ? 'Wallet balance' : 'Available to withdraw'}: {limit === undefined ? '—' : formatUnits(limit, 18) + ' STK'}</div>
        <button className="primary" type="button" aria-describedby="amount-help"
          disabled={!current || busy || transaction?.uncertain || !!reason} onClick={() => void submit(action)}>
          {busy ? 'Transaction in progress…' : action === 'Approve' ? 'Approve STK' : action === 'Stake' ? 'Stake STK' : 'Withdraw STK'}
        </button>
        <p id="amount-help">{!current ? 'Waiting for current pool data.' : transaction?.uncertain ? 'Check the pending receipt before sending another transaction.' : busy ? 'Follow the transaction status below.' : !input ? 'Enter an amount to continue.'
          : reason ?? (action === 'Approve' ? 'Approve this amount in MetaMask, then select Stake STK.' : 'Confirm the transaction in MetaMask.')}</p>
        {mode === 'Stake' && displayed?.balance === 0n && <p className="available">You need test STK in this wallet before you can stake.</p>}
        {status}{receiptButton}
      </section>
      <section className="entry pool-summary">
        <h2>Rewards</h2>
        <p>In your wallet <strong>{displayed ? formatUnits(displayed.rewardBalance, 18) + ' RWD' : '—'}</strong></p>
        <button disabled={!current || busy || transaction?.uncertain || !!blocked('Claim', current)} onClick={() => void submit('Claim')}>Claim RWD</button>
        {displayed?.earned === 0n && <p className="available">No rewards available to claim yet.</p>}
        <details>
          <summary>Pool details</summary>
          {displayed && <dl>
            <dt>Schedule</dt><dd>{displayed.schedule}</dd>
            <dt>Total staked</dt><dd>{formatUnits(displayed.total, 18)} STK</dd>
            <dt>Reward rate</dt><dd>{formatUnits(displayed.rate, 18)} RWD/s</dd>
            <dt>Ends at</dt><dd>{displayed.endsAt ? (displayed.endsAt <= 8_640_000_000_000n ? new Date(Number(displayed.endsAt) * 1000).toLocaleString() : 'Unix second ' + displayed.endsAt) : '—'}</dd>
            <dt>Allowance</dt><dd>{formatUnits(displayed.allowance, 18)} STK</dd>
          </dl>}
          <p>Pool <code>{deployment.pool.address}</code></p>
          <p>RPC <code>{deployment.rpcUrl}</code></p>
          <button disabled={!current || busy || transaction?.uncertain || !!blocked('Revoke', current)} onClick={() => void submit('Revoke')}>Revoke allowance</button>
        </details>
        <button className="refresh" disabled={state.isFetching} onClick={() => void state.refetch()}>{state.isFetching ? 'Refreshing…' : 'Refresh pool data'}</button>
      </section>
    </div>
  </>
}
