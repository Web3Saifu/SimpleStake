import { QueryClient } from '@tanstack/react-query'
import { http } from 'viem'
import { foundry, sepolia } from 'viem/chains'
import { createConfig } from 'wagmi'
import { injected } from 'wagmi/connectors'
import localDeployment from '../../deployments/31337-rewards-active.json'
import publicDeployment from '../../deployments/11155111-rewards-active.json'

export const anvil = { ...foundry, name: 'Local Anvil', rpcUrls: {
  default: { http: [localDeployment.rpcUrl] },
} } as const

export const deployment = import.meta.env.VITE_STAKING_NETWORK === 'anvil' ? localDeployment : publicDeployment
export const stakingChain = deployment.chainId === sepolia.id ? sepolia : anvil

export const walletConfig = createConfig({
  chains: [stakingChain],
  connectors: [injected({ target: 'metaMask' })],
  transports: {
    [anvil.id]: http(localDeployment.rpcUrl),
    [sepolia.id]: http(publicDeployment.rpcUrl),
  },
})

export const queryClient = new QueryClient()
