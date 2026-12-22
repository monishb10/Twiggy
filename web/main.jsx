import React from 'react'
import { createRoot } from 'react-dom/client'
import menuData from './menu.json'
import './style.css'

const { restaurant, dishes: menu } = menuData

function Dish({ dish }) {
  return (
    <article id={dish.id}>
      <div className="details">
        <span className={dish.veg_type}>{dish.veg_type}</span>
        <span>Spice {dish.spice_level}/5</span>
        <meter min="0" max="5" value={dish.spice_level} aria-hidden="true" />
      </div>
      <div className="row">
        <h3>{dish.name}</h3>
        <strong>₹{dish.price}</strong>
      </div>
      <p>{dish.allergens.length
        ? 'Allergens: ' + dish.allergens.join(', ').replaceAll('_', ' ')
        : 'No allergens listed.'}</p>
    </article>
  )
}

function App() {
  return (
    <main>
      <header>✦ Twiggy Genie</header>
      <section>
        <b>{restaurant.is_open ? 'Open now' : 'Closed'}</b>
        <h1>{restaurant.name}</h1>
        <div><em>★ {restaurant.rating}</em> · {restaurant.cuisine} · {restaurant.city}</div>
      </section>
      <div className="row">
        <h2>Menu</h2>
        <small>{menu.length} dishes</small>
      </div>
      <div className="grid">
        {menu.map(dish => <Dish key={dish.id} dish={dish} />)}
      </div>
    </main>
  )
}

createRoot(document.getElementById('root')).render(<App />)
