import heroUrl from '../assets/hero.svg'
import './Hero.css'

// Keira's hero mark (bowl and whisk) above an empty-state message. Decorative only.
export default function Hero() {
  return <img className="hero" src={heroUrl} alt="" aria-hidden="true" />
}
