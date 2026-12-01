import { isAddress, isAddressEqual, isHash, parseAbi, type Address, type PublicClient } from 'viem'
import deployment from '../../deployments/31337-rewards-active.json'
import { verifiedStk } from './stk'

export const poolAbi = parseAbi([
  'function stakingToken() view returns (address)',
  'function deposits(address) view returns (uint256)',
  'function totalDeposits() view returns (uint256)',
  'function stake(uint256)',
  'function withdraw(uint256)',
  'function rewardToken() view returns (address)',
  'function rewardRate() view returns (uint256)',
  'function endsAt() view returns (uint256)',
  'function earned(address) view returns (uint256)',
  'function claim()',
])

export async function readPool(client: PublicClient, owner: Address) {
  const { address, transactionHash, blockHash } = deployment.pool
  if (!isAddress(address) || !isHash(transactionHash) || !isHash(blockHash)) throw new Error('Invalid pool record')
  const pool = { address, abi: poolAbi } as const
  const [token, reward, receipt, code, block] = await Promise.all([
    verifiedStk(client, deployment.chainId, deployment.token),
    verifiedStk(client, deployment.chainId, deployment.rewardToken, 'RWD'),
    client.getTransactionReceipt({ hash: transactionHash }),
    client.getCode({ address }),
    client.getBlock({ blockTag: 'latest' }),
  ])
  if (!code || receipt.status !== 'success' || receipt.blockHash !== blockHash ||
    !receipt.contractAddress || !isAddressEqual(address, receipt.contractAddress)) throw new Error('Pool deployment mismatch')
  const blockNumber = block.number
  const [boundToken, balance, allowance, deposit, total, boundReward, earned, rewardBalance, rate, endsAt] = await Promise.all([
    client.readContract({ ...pool, blockNumber, functionName: 'stakingToken' }),
    client.readContract({ ...token, blockNumber, functionName: 'balanceOf', args: [owner] }),
    client.readContract({ ...token, blockNumber, functionName: 'allowance', args: [owner, address] }),
    client.readContract({ ...pool, blockNumber, functionName: 'deposits', args: [owner] }),
    client.readContract({ ...pool, blockNumber, functionName: 'totalDeposits' }),
    client.readContract({ ...pool, blockNumber, functionName: 'rewardToken' }),
    client.readContract({ ...pool, blockNumber, functionName: 'earned', args: [owner] }),
    client.readContract({ ...reward, blockNumber, functionName: 'balanceOf', args: [owner] }),
    client.readContract({ ...pool, blockNumber, functionName: 'rewardRate' }),
    client.readContract({ ...pool, blockNumber, functionName: 'endsAt' }),
  ])
  if (!isAddressEqual(boundToken, token.address)) throw new Error('Unexpected staking token')
  if (!isAddressEqual(boundReward, reward.address)) throw new Error('Unexpected reward token')
  const schedule = endsAt === 0n ? 'Awaiting activation' : block.timestamp < endsAt ? 'Active' : 'Ended'
  return { pool, token, balance, allowance, deposit, total, earned, rewardBalance, rate, endsAt, schedule }
}
