import { Logo } from './icons.jsx'
import './BrandLogo.css'

/* Lockup condiviso Intro, Header e Footer: eclissi (opzionale) + "EARTH" bold bianco
   + "OS" maiuscolo blu ghiaccio tracciato sulla stessa baseline ottica.
   La dimensione si eredita dal contenitore. */
export default function BrandLogo({ className = '', mark = true }) {
  return (
    <span className={`brand-logo${className ? ` ${className}` : ''}`} aria-hidden="true">
      {mark && <Logo className="brand-logo__logo" />}
      <span className="brand-logo__word">
        EARTH<span className="brand-logo__os">OS</span>
      </span>
    </span>
  )
}
