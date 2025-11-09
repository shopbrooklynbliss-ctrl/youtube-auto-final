import Link from 'next/link'
import { useAuth } from '../context/AuthContext'

export default function Layout({ children }: { children: React.ReactNode }) {
  const { authenticated } = useAuth()
  return (
    <div>
      <header style={{ padding: '1rem', borderBottom: '1px solid #eaeaea' }}>
        <nav style={{ display: 'flex', gap: '1rem' }}>
          <Link href="/">Home</Link>
          {!authenticated && <Link href="/login">Login</Link>}
          {!authenticated && <Link href="/register">Register</Link>}
          {authenticated && <Link href="/dashboard">Dashboard</Link>}
        </nav>
      </header>
      <main>{children}</main>
    </div>
  )
}