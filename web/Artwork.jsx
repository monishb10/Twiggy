import React from 'react'

export function Mark() {
  return <svg aria-hidden="true" viewBox="0 0 48 48" width="42" height="42">
    <rect width="48" height="48" rx="15" fill="#cb420b"/>
    <path fill="#fff" d="M7 24h34q-1 10-12 12v3H19v-3Q9 34 7 24M24 5Q25 17 36 17Q25 18 24 29Q22 18 12 17Q22 16 24 5"/>
    <path fill="#ffce83" d="M35 6q0 5 5 5-5 0-5 6-1-6-6-6 5 0 6-5"/>
  </svg>
}

export function EmptyBag() {
  return <svg aria-hidden="true" width="150" height="118" viewBox="0 0 150 118">
    <ellipse cx="76" cy="102" rx="58" ry="6" fill="#ffead8"/>
    <circle cx="76" cy="57" r="49" fill="#fff3e9"/>
    <g stroke="#b74512" strokeWidth="2.3" strokeLinejoin="round" strokeLinecap="round">
      <path d="M45 42 36 96l17 6 55-5-8-58-55 3Z" fill="#ffb479"/>
      <path d="M45 42 51 102l60-5-8-58Z" fill="#ffe1bd"/>
      <path d="M60 46c-3-35 27-40 27-2" fill="none"/>
      <path d="M67 74q10 13 21-2M62 62v3m28-5v3" fill="none" strokeWidth="3"/>
      <path d="m119 21 3 8 8 2-8 3-2 8-3-7-8-3 7-3zM28 53l2 6 6 1-5 3-2 6-2-6-6-2 6-2z" fill="#ffaf58" stroke="none"/>
      <path d="m31 26 6 6m-15 5 9 2m91 33 8-4" stroke="#ec8b4e"/>
    </g>
  </svg>
}

// A small, deterministic illustration of a biryani bowl. The grains are decorative.
function Grains() {
  let seed = 123
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  return Array.from({length: 430}, (_,i) => {
    const a = random()*6.28, r = Math.sqrt(random())*119
    const color = ['#ffedb4','#fff5d7','#ffbf4e','#ea8a27','#ffd77e'][i%5]
    return <path key={i} transform={'translate('+r*Math.cos(a)+' '+r*Math.sin(a)+') rotate('+random()*360+')'}
      d="M-5 0Q1 -2 5 0" stroke={color} strokeWidth="3.6" strokeLinecap="round" fill="none"/>
  })
}

export const Feast = React.memo(function Feast() {
  return <svg className="feast" aria-hidden="true" viewBox="0 0 540 284">
    <defs>
      <g id="sprig">
        <path d="M0 0Q17-12 29-5Q20 9 0 0M0 0Q3-22 16-20Q17-5 0 0M0 0Q-3-19-17-16Q-19-4 0 0" fill="#498349"/>
        <path d="M0 0l22-5M-4 4 11-15M0 0l-11-12" stroke="#89ad54" strokeWidth="1.7"/>
      </g>
      <g id="tikka">
        <path fill="#9f3915" d="M-28-11q9-21 40-15 26 8 16 30l-9 17Q-2 36-21 16Z"/>
        <path fill="#df5818" d="M-28-11q13-22 38-17Q35-21 24 2L9 19-17 12Z"/>
        <path fill="#ff9134" d="m-23-11 10-11L8-23 21-10 0-12-14 0Z"/>
        <path fill="#802e18" d="m-13 11 9-9 7 6-9 5M5-20l7 4 5 8-10-3M-20-7l6-5-2 8"/>
      </g>
      <g id="lemon">
        <circle r="34" fill="#f6b61c"/><circle r="30" fill="#fff6c9"/>
        {[0,45,90,135,180,225,270,315].map(a=><path key={a} transform={'rotate('+a+')'} d="M-1-4-9-24Q0-29 9-24L1-4Z" fill="#ffd452"/>)}
      </g>
      <g id="chili">
        <path d="M0 1Q-52 26-65-7Q-67-24-48-18Q-42-1 0 1" fill="#c9300e"/>
        <path d="M-48-11Q-43-3-27 0" stroke="#ff8050" strokeWidth="3" fill="none"/>
        <path d="M-54-21l-2 11-9-1-9-17 9 6Z" fill="#487344"/>
      </g>
    </defs>
    <circle cx="318" cy="140" r="209" fill="#ffdfc1"/>
    <circle cx="318" cy="140" r="194" fill="none" stroke="#fff6e6" strokeWidth="2" strokeDasharray="4 8"/>
    <g transform="rotate(15 360 125)">
      <path d="M340-60H483V351H340z" fill="#e98549"/>
      {[351,359,463,472].map(x=><path key={x} d={'M'+x+'-60v411'} stroke="#ffc887" strokeWidth="4"/>)}
    </g>
    <g transform="translate(291 144)" className="plate">
      <circle r="150" fill="#ad4e24"/><circle cy="-5" r="149" fill="#fffcf1"/>
      <circle cy="-5" r="140" stroke="#dc642a" strokeWidth="3" fill="none"/>
      <circle cy="-5" r="134" stroke="#e88d54" strokeWidth="3" strokeDasharray="2 6" fill="none"/>
      <circle r="126" fill="#f3ac43"/>
      <Grains/>
      <use href="#tikka" transform="translate(-53 -59) rotate(24)"/>
      <use href="#tikka" transform="translate(35 -54) rotate(-37)"/>
      <use href="#tikka" transform="translate(-14 17) rotate(95)"/>
      <use href="#tikka" transform="translate(65 47) rotate(195)"/>
      <use href="#tikka" transform="translate(-54 74) rotate(-70) scale(.8)"/>
      <g fill="none" stroke="#b75469" strokeWidth="5">
        <path d="M-95 33a33 33 0 1 1 44-22M-86 26a22 22 0 1 1 24-17M45-6a33 33 0 1 0 64-14M54-9a24 24 0 1 0 45-13"/>
      </g>
      <use href="#lemon" x="-10" y="-87"/>
      <use href="#chili" transform="translate(38 75) rotate(14)"/>
      {['-64 -37','17 2','72 -69','-78 49','-24 -33','47 85','-14 102','104 21'].map((xy,i)=><use key={xy} href="#sprig" transform={'translate('+xy+') rotate('+i*57+') scale(.84)'}/>)}
    </g>
    <g transform="translate(129 205)" className="plate">
      <circle r="57" fill="#a74d26"/><circle cy="-4" r="56" fill="#fffbec"/>
      <circle cy="-4" r="48" fill="#f4eedc" stroke="#e1d0ab" strokeWidth="3"/>
      <path stroke="#c48791" strokeWidth="7" d="M-28-19h7m42 37h8m-52 5h8m29-46h8M-3 33h7"/>
      <path stroke="#8db76d" strokeWidth="8" d="M-30 5h7m54-16h6M-6-34h7m7 51h8"/>
      <use href="#sprig" transform="rotate(-21)"/>
    </g>
    <use href="#sprig" transform="translate(114 54) rotate(-48) scale(1.2)"/>
    <use href="#chili" transform="translate(498 249) rotate(74)"/>
    <use href="#lemon" transform="translate(477 57) scale(.85)"/>
    <path fill="#e37832" d="m49 100 4 13 13 4-13 4-4 13-4-13-13-4 13-4zM493 109l3 9 9 3-9 3-3 9-3-9-9-3 9-3Z"/>
  </svg>
})
