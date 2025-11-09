import Head from 'next/head'
import Link from 'next/link'
import Layout from '../components/Layout'

export default function Home() {
  return (
    <Layout>
      <Head>
        <title>YouTube Auto</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <section style={{ padding: '2rem' }}>
        <h1>Welcome to YouTube Auto</h1>
        <p>Automate generation and management of YouTube videos.</p>
        <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
          <Link href="/login"><button>Login</button></Link>
          <Link href="/register"><button>Register</button></Link>
        </div>
      </section>
    </Layout>
  )
}