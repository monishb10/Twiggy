import React, {useEffect, useRef, useState} from 'react'
import {ArrowRight, MapPin} from 'lucide-react'
import {Mark} from './Artwork.jsx'
import {cities} from './ui.jsx'
import './welcome.css'

function FoodLoop() {
  const video=useRef(null)
  const [failed,setFailed]=useState(false)

  useEffect(()=>{
    const player=video.current
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)')
    function updatePlayback() {
      if (motion.matches || navigator.connection?.saveData) {
        player.pause()
        return
      }
      player.muted=true
      // The poster remains visible when the browser declines autoplay.
      player.play().catch(()=>{})
    }
    updatePlayback()
    motion.addEventListener('change',updatePlayback)
    return ()=>{
      motion.removeEventListener('change',updatePlayback)
      player.pause()
    }
  },[])

  return <div className="welcomeFilm" aria-hidden="true">
    <video ref={video} muted loop playsInline preload="none" tabIndex={-1}
      poster="/twiggy-welcome.webp" src="/twiggy-welcome.mp4"
      onError={()=>setFailed(true)} hidden={failed}/>
  </div>
}

export function Welcome({notice,loading}) {
  useEffect(()=>{
    const title=document.title
    document.title='Twiggy Genie · Get started'
    return ()=>{document.title=title}
  },[])
  if (loading) return <main className="welcome welcomeLoading" role="status">
    <div className="brand"><Mark/><span>Twiggy <em>Genie</em></span></div>
    <span className="sr">Opening Twiggy…</span>
  </main>
  return <main className="welcome">
    <div className="brand"><Mark/><span>Twiggy <em>Genie</em></span></div>
    <div className="welcomeCopy">
      <h1>Your next meal,<br/>
        <em>one chat <span>away.<svg viewBox="0 0 240 23" aria-hidden="true">
          <path d="M2 18 Q94 -6 225 6 Q245 10 231 12 Q123 7 7 22 Q0 23 2 18Z"/>
        </svg></span></em>
      </h1>
      <p>Tell Genie what you’re craving. <span>Find dishes that fit your taste, diet and budget.</span></p>
      <a className="welcomeStart" href="/login">Get Started <ArrowRight aria-hidden="true"/></a>
      {notice && <p role="alert">{notice}</p>}
    </div>
    <div className="welcomeCities">
      <MapPin aria-hidden="true"/>
      <span>Across {cities.length} cities in India</span>
      <ul>{cities.map(city=><li key={city}>{city}</li>)}</ul>
    </div>
    <FoodLoop/>
  </main>
}
