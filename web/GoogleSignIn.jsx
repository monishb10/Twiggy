import React, {useEffect, useRef, useState} from 'react'
import {api} from './ui.jsx'

let scriptReady
function loadGoogle() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id)
  if (!scriptReady) {
    scriptReady=new Promise((resolve,reject)=>{
      const script=document.createElement('script')
      const fail=()=>{
        clearTimeout(timer)
        script.remove()
        scriptReady=null
        reject(new Error('Google is unavailable.'))
      }
      const timer=setTimeout(fail,15000)
      script.src='https://accounts.google.com/gsi/client'
      script.async=true
      script.onload=()=>{
        clearTimeout(timer)
        if (window.google?.accounts?.id) resolve(window.google.accounts.id)
        else fail()
      }
      script.onerror=fail
      document.head.append(script)
    })
  }
  return scriptReady
}

export function GoogleSignIn({onLogin}) {
  const mount=useRef(null)
  const [stage,setStage]=useState('loading')
  const [error,setError]=useState('')
  const [attempt,setAttempt]=useState(0)
  const callback=useRef(onLogin)
  callback.current=onLogin

  useEffect(()=>{
    let active=true
    let submitting=false
    function fail(message) {
      if (!active) return
      setError(message)
      setStage('error')
    }
    async function finish({credential}) {
      if (!active || submitting) return
      submitting=true
      setStage('busy')
      try {
        await api('auth/google','POST',{credential})
        const user=await api('profile')
        if (!user) return fail('Please allow cookies for Twiggy and try again.')
        if (active) callback.current(user)
      } catch (err) {
        fail(err.status ? err.message : 'Could not reach Twiggy. Check your connection and try again.')
      }
    }
    async function setup() {
      const config=await api('auth/google')
      if (!active) return
      if (!config.enabled) return fail('Google sign-in is currently unavailable.')
      const google=await loadGoogle()
      if (!active) return
      google.initialize({
        client_id:config.clientId,nonce:config.nonce,auto_select:false,ux_mode:'popup',
        callback:finish
      })
      const box=mount.current
      box.replaceChildren()
      google.renderButton(box,{theme:'outline',size:'large',text:'continue_with',
        shape:'pill',width:Math.min(400,box.clientWidth)})
      setStage('ready')
    }
    setup().catch(()=>fail('Could not load Google sign-in. Check your connection and try again.'))
    return ()=>{active=false}
  },[attempt])

  return <div className="googleEntry">
    <div className="googleMount" ref={mount} hidden={stage==='error'} inert={stage==='busy'}/>
    {stage==='loading' && <p role="status">Loading Google sign-in…</p>}
    {stage==='busy' && <p role="status">Opening your account…</p>}
    {stage==='error' && <>
      <p role="alert">{error}</p>
      <button className="link" type="button" onClick={()=>{
        setStage('loading')
        setAttempt(n=>n+1)
      }}>Try again</button>
    </>}
  </div>
}
