import WalletControls from './WalletControls'
import PoolDashboard from './PoolDashboard'

export default function App() {
  return <>
    <header><span className="brand-mark" aria-hidden="true">S</span>SimpleStake<WalletControls /></header>
    <main>
      <h1>Stake STK</h1>
      <PoolDashboard />
    </main>
  </>
}
