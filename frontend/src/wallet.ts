import { QueryClient } from '@tanstack/react-query'
import { http } from 'viem'
import { foundry } from 'viem/chains'
import { createConfig } from 'wagmi'
import { injected } from 'wagmi/connectors'
import deployment from '../../deployments/31337-rewards-active.json'

export const anvil = { ...foundry, name: 'Local Anvil', rpcUrls: {
  default: { http: [deployment.rpcUrl] },
} } as const

export const walletConfig = createConfig({
  chains: [anvil],
  connectors: [injected({ target: 'metaMask' })],
  transports: { [anvil.id]: http(anvil.rpcUrls.default.http[0]) },
})

export const queryClient = new QueryClient()
