import React, {useState} from 'react'
import {ArrowLeft, ArrowRight, Soup} from 'lucide-react'
import './food-quote.css'

// Each line stands alone on a poster and reads inline on smaller cards.
// The first design is adapted from the supplied poster signed ~omya15.
const quotes = {
  genie:       ['All I', <>Need <span className="quoteIs">is</span></>, 'love', 'food.'],
  discover:    ['You had', 'me at', 'hello', 'dosa.'],
  restaurants: ['Follow', 'your', 'heart', 'hunger.'],
  menu:        ['Just', 'one', 'bite', 'plate.'],
  login:       ['Home', 'is a', 'place', 'taste.'],
  signup:      ['Love at', 'first', 'sight', 'bite.'],
  profile:     ['My', 'happy', 'place', 'plate.'],
  settings:    ['Keep', 'it', 'simple', 'spicy.'],
  orders:      ['One', 'more', 'episode', 'idli.'],
  cart:        ['Good', 'things take', 'time', 'thyme.']
}
const pages = Object.keys(quotes)
const pad = n => String(n).padStart(2,'0')

export function FoodQuote({page,poster=false}) {
  const [index,setIndex] = useState(() => Math.max(0,pages.indexOf(page)))
  const key = poster ? pages[index] : page
  const [first,second,cut,last] = quotes[key]
  const move = step => setIndex(current => (current + step + pages.length) % pages.length)
  return <section className={'foodQuote '+(poster?'quotePoster':'quoteStrip')} aria-label="Food quote">
    <Soup aria-hidden="true" className="quoteSketch"/>
    <div className="quoteCopy" aria-live={poster?'polite':'off'} aria-atomic="true">
      <p className={'quoteType quote-'+key}>
        <span>{first}</span>{' '}<span>{second}</span>{' '}
        <s><span className="sr">Cross out </span>{cut}</s>{' '}
        <strong>{last}</strong>
      </p>
      {key==='genie' && <small>~omya15</small>}
    </div>
    {poster && <div className="quoteControls">
      <span>{pad(index+1)} <span>/ {pad(pages.length)}</span></span>
      <button type="button" aria-label="Previous quote" onClick={()=>move(-1)}><ArrowLeft/></button>
      <button type="button" aria-label="Next quote" onClick={()=>move(1)}><ArrowRight/></button>
    </div>}
  </section>
}
