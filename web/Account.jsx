import React, { useEffect, useState } from 'react'
import Shop from './Shop.jsx'

async function request(path, method = 'GET', data) {
  const response = await fetch('/api/' + path, {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  })
  if (response.status === 401 && path === 'profile' && method === 'GET') return null
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'Account request failed.')
  return result
}

export default function Account() {
  const [mode, setMode] = useState('login')
  const [user, setUser] = useState(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(true)

  async function run(action) {
    setBusy(true)
    setMessage('')
    try { await action() }
    catch (error) { setMessage(error.message) }
    finally { setBusy(false) }
  }
  useEffect(() => { run(async () => setUser(await request('profile'))) }, [])

  function submit(event) {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    run(async () => {
      if (!user) {
        await request('auth/' + mode, 'POST', data)
        setUser(await request('profile'))
        return
      }
      data.budget = Number(data.budget)
      data.allergens = data.allergens.split(',').map(a => a.trim()).filter(Boolean)
      setUser(await request('profile', 'PUT', data))
      setMessage('Profile saved.')
    })
  }

  function logout() {
    run(async () => {
      await request('auth/logout', 'POST')
      setUser(null)
      setMode('login')
    })
  }

  const profile = user?.profile
  const signup = mode === 'signup'
  return <><details className="account">
    <summary>My food profile</summary>
    <form key={user?.id || mode} onSubmit={submit}>
      <fieldset disabled={busy}>
        {user ? <>
          <label>City<input name="city" defaultValue={profile.city} required maxLength="100" /></label>
          <label>Delivery address<input name="address" autoComplete="street-address" defaultValue={profile.address} maxLength="500" /></label>
          <label>Diet<select name="diet" defaultValue={profile.diet}>
            {['veg','jain','eggetarian','nonveg'].map(d => <option key={d}>{d}</option>)}
          </select></label>
          <label>Allergens (comma-separated)<input name="allergens" defaultValue={profile.allergens.join(', ')} /></label>
          <label>Default budget (₹)<input type="number" min="0" name="budget" required defaultValue={profile.budget} /></label>
          <div><button>Save profile</button> <button type="button" onClick={logout}>Log out</button></div>
        </> : <>
          <label>Email<input name="email" type="email" autoComplete="username" required /></label>
          <label>Password (at least 10 characters)<input name="password" type="password" minLength="10"
            autoComplete={signup ? 'new-password' : 'current-password'} required /></label>
          <div><button>{signup ? 'Sign up' : 'Log in'}</button>{' '}
            <button type="button" onClick={() => { setMode(signup ? 'login' : 'signup'); setMessage('') }}>
              {signup ? 'Back to login' : 'Create account'}
            </button></div>
        </>}
      </fieldset>
      <p role="status">{busy ? 'Please wait…' : message}</p>
    </form>
  </details>
  {user ? <Shop key={JSON.stringify(user)} profile={profile} request={request} />
    : !busy && <p className="hint">Log in under My food profile to search dishes and save a cart.</p>}
  </>
}
