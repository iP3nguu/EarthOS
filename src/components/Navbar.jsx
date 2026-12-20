import { useEffect, useRef, useState } from 'react'
import { Close, Menu } from './icons.jsx'
import BrandLogo from './BrandLogo.jsx'
import { useLanguage } from '../i18n/useLanguage.js'
import useGlassSheen from '../hooks/useGlassSheen.js'
import {
  isSoundEnabled,
  setSoundEnabled,
  subscribeSound,
  playNavTick,
  playToggle,
} from '../lib/soundEngine.js'
import './Navbar.css'

/* Toggle audio con 3 barrette equalizer animate; aria-label IT/EN ("Audio" / "Mute"). */
function SoundToggle() {
  const { t } = useLanguage()
  const [on, setOn] = useState(() => isSoundEnabled())

  useEffect(() => subscribeSound(setOn), [])

  const toggle = () => {
    const next = !on
    setSoundEnabled(next)
    playToggle()
  }

  return (
    <button
      type="button"
      className={`sound-toggle${on ? ' is-on' : ''}`}
      aria-label={on ? t.audio.disable : t.audio.enable}
      aria-pressed={on}
      title={on ? t.audio.disable : t.audio.enable}
      onClick={toggle}
    >
      <span className="sound-toggle__bars" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
    </button>
  )
}

export default function Navbar({ active = null, introHidden = false }) {
  const { lang, setLang, t } = useLanguage()
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(() => window.scrollY > 24)
  const { onGlassMove } = useGlassSheen()
  const pillRef = useRef(null)
  const lensRef = useRef(null)
  const linkRefs = useRef({})

  const links = t.nav.links
  const activeHref = links.some((link) => link.id === active) ? `#${active}` : null

  /* Cambio lingua senza salti di scroll: la Hero si rimisura, scrollY resta dov'era. */
  const switchLang = (next) => {
    if (next === lang) return
    playToggle()
    const y = window.scrollY
    setLang(next)
    requestAnimationFrame(() => {
      if (Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y)
    })
  }

  /* Scroll passivo con rAF: setState solo quando la soglia cambia davvero
     (zero re-render a ogni pixel di scroll). */
  useEffect(() => {
    let current = window.scrollY > 24
    let rafId = 0
    const update = () => {
      rafId = 0
      const next = window.scrollY > 24
      if (next === current) return
      current = next
      setScrolled(next)
    }
    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(update)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [])

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  /* Lente di vetro: si posiziona dietro al link attivo misurando le rect reali.
     Ricalcola anche al cambio lingua (le etichette cambiano larghezza). */
  useEffect(() => {
    const pill = pillRef.current
    const lens = lensRef.current
    if (!pill || !lens) return undefined
    let rafId = 0
    const place = () => {
      rafId = 0
      if (!pill.offsetWidth) return
      const targetHref = activeHref ?? links[0].href
      const linkEl = linkRefs.current[targetHref]
      if (!linkEl) return
      const pillRect = pill.getBoundingClientRect()
      const linkRect = linkEl.getBoundingClientRect()
      lens.style.width = `${linkRect.width}px`
      lens.style.transform = `translate3d(${linkRect.left - pillRect.left - pill.clientLeft}px, 0, 0)`
    }
    const schedule = () => {
      if (!rafId) rafId = requestAnimationFrame(place)
    }
    place()
    window.addEventListener('resize', schedule)
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null
    if (observer) observer.observe(pill)
    for (const link of links) {
      const el = linkRefs.current[link.href]
      if (observer && el) observer.observe(el)
    }
    if (document.fonts) document.fonts.ready.then(schedule, schedule)
    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      window.removeEventListener('resize', schedule)
      if (observer) observer.disconnect()
    }
  }, [activeHref, lang, links])

  return (
    /* key={lang}: al cambio IT | EN la barra si rimonta subito, così il testo
       non resta in inglese sotto un overlay/modale aperto (paint composito stale). */
    <header
      key={lang}
      className={`nav${scrolled ? ' is-scrolled' : ''}${open ? ' is-menu-open' : ''}${introHidden ? ' is-intro-hidden' : ''}`}
    >
      <a className="nav__brand" href="#top" aria-label={t.a11y.brandHome}>
        <BrandLogo />
      </a>

      <nav className="nav__pill" ref={pillRef} aria-label={t.a11y.mainNav}>
        <span
          className={`nav__lens${activeHref ? ' is-visible' : ''}`}
          ref={lensRef}
          aria-hidden="true"
        />
        <ul>
          {links.map((link) => (
            <li key={link.id}>
              <a
                ref={(node) => {
                  linkRefs.current[link.href] = node
                }}
                href={link.href}
                className={activeHref === link.href ? 'is-active' : undefined}
                aria-current={activeHref === link.href ? 'location' : undefined}
                onClick={() => {
                  playNavTick(link.id)
                  setOpen(false)
                }}
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="nav__actions">
        <SoundToggle />
        <div className="lang-toggle" role="group" aria-label={t.nav.langGroup} onPointerMove={onGlassMove}>
          <span className={`lang-toggle__thumb${lang === 'en' ? ' is-en' : ''}`} aria-hidden="true" />
          <button
            type="button"
            className={`lang-toggle__btn${lang === 'it' ? ' is-active' : ''}`}
            aria-pressed={lang === 'it'}
            lang="it"
            onClick={() => switchLang('it')}
          >
            IT
          </button>
          <button
            type="button"
            className={`lang-toggle__btn${lang === 'en' ? ' is-active' : ''}`}
            aria-pressed={lang === 'en'}
            lang="en"
            onClick={() => switchLang('en')}
          >
            EN
          </button>
        </div>

        <a
          className="btn btn--light nav__cta"
          href="#azione"
          onPointerMove={onGlassMove}
          onClick={() => playNavTick('azione')}
        >
          {t.nav.cta}
        </a>
        <button
          className="nav__burger"
          type="button"
          aria-label={open ? t.a11y.closeMenu : t.a11y.openMenu}
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => {
            playNavTick()
            setOpen((value) => !value)
          }}
        >
          {open ? <Close /> : <Menu />}
        </button>
      </div>

      {open && (
        <div className="nav__sheet" id="mobile-menu">
          <ul>
            {links.map((link) => (
              <li key={link.id}>
                <a href={link.href} onClick={() => setOpen(false)}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
          <a className="btn btn--light nav__sheet-cta" href="#azione" onClick={() => setOpen(false)}>
            {t.nav.cta}
          </a>
        </div>
      )}
    </header>
  )
}
