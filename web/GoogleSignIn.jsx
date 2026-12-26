import React, {useEffect, useRef, useState} from 'react'
import {api} from './ui.jsx'

let scriptReady
function loadGoogle() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id)
  if (!scriptReady) {
    scriptReady=new Promise((resolve,reject)=>{
      const script=document.createElement('script')
      script.src='https://accounts.google.com/gsi/client'
      script.async=true
      script.onload=()=>resolve(window.google.accounts.id)
      script.onerror=()=>{script.remove();scriptReady=null;reject(new Error('Google is unavailable.'))}
      document.head.append(script)
    })
  }
  return scriptReady
}

export function GoogleSignIn({onLogin,busy,setBusy,linking,setLinking}) {
  const mount=useRef(null)
  const [stage,setStage]=useState('loading')
  const [error,setError]=useState('')
  const [attempt,setAttempt]=useState(0)
  const [email,setEmail]=useState('')
  const credential=useRef(null)
  const callback=useRef(null)

  function restart() {
    credential.current=null
    setEmail('')
    setLinking(false)
    setError('')
    setStage('loading')
    setAttempt(n=>n+1)
  }

  async function finish(token,password) {
    if (busy || !token) return
    setBusy(true)
    setError('')
    try {
      const response=await fetch('/api/auth/google',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({credential:token,...(password!==undefined?{link:true,password}:{})})
      })
      const result=await response.json()
      if (response.status===409 && result.code==='LINK_PASSWORD') {
        credential.current=token
        setEmail(result.email)
        setLinking(true)
        return
      }
      if (!response.ok) {
        if (result.code==='GOOGLE_RETRY') restart()
        setError(result.error || 'Google sign-in failed. Please try again.')
        return
      }
      credential.current=null
      const user=await api('profile')
      if (!user) throw new Error()
      onLogin(user)
    } catch {
      setError('Could not finish signing in. Reload the page and try again.')
    } finally {setBusy(false)}
  }
  callback.current=token=>{if (!linking) finish(token)}

  useEffect(()=>{
    let active=true
    async function setup() {
      const config=await api('auth/google')
      if (!active) return
      if (!config.enabled) {setStage('disabled');return}
      const google=await loadGoogle()
      if (!active || !mount.current) return
      google.initialize({
        client_id:config.clientId,nonce:config.nonce,auto_select:false,ux_mode:'popup',
        callback:response=>{if (active) callback.current(response.credential)}
      })
      const box=mount.current
      box.replaceChildren()
      google.renderButton(box,{theme:'outline',size:'large',text:'continue_with',
        shape:'rectangular',width:Math.min(400,box.clientWidth)})
      setStage('ready')
    }
    setup().catch(()=>{if (active) setStage('unavailable')})
    return ()=>{active=false;credential.current=null}
  },[attempt])

  if (stage==='disabled') return null
  return <div className="googleEntry">
    <div className="googleMount" ref={mount} hidden={linking || stage==='unavailable'}
      inert={busy} aria-busy={busy}/>
    {stage==='unavailable' && <p className="googleFallback">Google sign-in is unavailable.
      <button className="link" type="button" onClick={restart}>Try again</button></p>}
    {linking && <form className="stack" onSubmit={event=>{
      event.preventDefault()
      const input=event.currentTarget.elements.password
      finish(credential.current,input.value)
      input.value=''
    }}>
      <p>There’s already a Twiggy account for <strong>{email}</strong>. Confirm your password once to connect Google and keep your orders.</p>
      <label>Twiggy password<input name="password" type="password" autoComplete="current-password" required autoFocus/></label>
      <button className="primary" disabled={busy}>{busy?'Connecting…':'Connect Google and sign in'}</button>
      <button className="link" type="button" disabled={busy} onClick={restart}>Back to sign in</button>
    </form>}
    {error && <p role="alert">{error}</p>}
    {!linking && stage!=='unavailable' && <div className="authDivider">or use email</div>}
  </div>
}
