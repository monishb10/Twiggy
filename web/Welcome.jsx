import React, {useEffect, useRef, useState} from 'react'
import {ArrowRight, ArrowUpRight, MapPin, Pause, Play} from 'lucide-react'
import {Mark} from './Artwork.jsx'
import {cities} from './ui.jsx'
import './welcome.css'

function FoodLoop() {
  const video=useRef(null)
  const progress=useRef(null)
  const [playing,setPlaying]=useState(false)
  const [failed,setFailed]=useState(false)

  useEffect(()=>{
    const player=video.current
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)')
    const stopMotion=()=>{if (motion.matches) player.pause()}
    // A blocked autoplay request leaves an explicit play control on the poster.
    player.muted=true
    if (!motion.matches && !navigator.connection?.saveData)
      player.play().catch(()=>setPlaying(false))
    motion.addEventListener('change',stopMotion)
    return ()=>{
      motion.removeEventListener('change',stopMotion)
      player.pause()
    }
  },[])

  function toggle() {
    const player=video.current
    if (player.paused) player.play().catch(()=>setPlaying(false))
    else player.pause()
  }
  const label=playing?'Pause background video':'Play background video'
  const Icon=playing?Pause:Play
  return <>
    <div className="welcomeFilm" aria-hidden="true">
      <video ref={video} muted loop playsInline preload="none" tabIndex={-1}
        poster="/twiggy-welcome.webp" src="/twiggy-welcome.mp4"
        onPlaying={()=>setPlaying(true)} onPause={()=>setPlaying(false)}
        onError={()=>setFailed(true)} hidden={failed}
        onTimeUpdate={({currentTarget:v})=>{
          if (progress.current && v.duration)
            progress.current.style.strokeDashoffset=100-100*v.currentTime/v.duration
        }}/>
    </div>
    {!failed && <button type="button" className="welcomeToggle" onClick={toggle}
      aria-label={label} title={label}>
      <svg viewBox="0 0 48 48" aria-hidden="true" className="welcomeProgress">
        <circle ref={progress} cx="24" cy="24" r="23" pathLength="100"/>
      </svg>
      <Icon fill="currentColor" aria-hidden="true"/>
    </button>}
  </>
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
    <div className="welcomeTop">
      <div className="brand"><Mark/><span>Twiggy <em>Genie</em></span></div>
      <a href="/login">Sign in <ArrowUpRight aria-hidden="true"/></a>
    </div>
    <div className="welcomeCopy">
      <h1>Your next meal,<br/>
        <em>one chat <span>away.<svg viewBox="0 0 240 23" aria-hidden="true">
          <path d="M2 18 Q94 -6 225 6 Q245 10 231 12 Q123 7 7 22 Q0 23 2 18Z"/>
        </svg></span></em>
      </h1>
      <p>Tell Genie what you’re craving. Find dishes that fit your taste, diet and budget.</p>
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
