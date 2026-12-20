import { useCallback, useEffect, useRef, useState } from 'react'
import { useLanguage } from '../i18n/useLanguage.js'
import useGlassSheen from '../hooks/useGlassSheen.js'
import BrandLogo from './BrandLogo.jsx'
import './IntroLoader.css'

/* Intro cinema 100% codice, nessun video (5.1s dal click).
   - Gate fermo: titolo e comandi sopra l'orizzonte, bande letterbox, grana leggera.
   - 0.0 → 0.9s: titolo, slogan e bottoni escono insieme; le bande restano.
   - 0.9 → 2.8s: alba orbitale (EarthBackground).
   - 3.05s la Hero, dopo un respiro nel buio; da 3.15s le bande si aprono. */

export const INTRO_FILM_MS = 5100
export const INTRO_REVEAL_MS = 3050
export const INTRO_NAV_MS = 3950

export default function IntroLoader({ phase = 'gate', replay = false, onStart, onLeave, onSkip }) {
  const { t } = useLanguage()
  const intro = t.intro
  const onLeaveRef = useRef(onLeave)
  const onStartRef = useRef(onStart)
  const doneRef = useRef(false)
  const startingRef = useRef(false)
  const rafRef = useRef(0)
  const [starting, setStarting] = useState(false)
  const [introStage, setIntroStage] = useState(phase)
  const { onGlassMove } = useGlassSheen()

  useEffect(() => {
    onLeaveRef.current = onLeave
  }, [onLeave])

  useEffect(() => {
    onStartRef.current = onStart
  }, [onStart])

  useEffect(
    () => () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    },
    [],
  )

  const finishFilm = useCallback(() => {
    if (doneRef.current) return
    doneRef.current = true
    if (onLeaveRef.current) onLeaveRef.current()
  }, [])

  const begin = useCallback((withAudio, event) => {
    if (startingRef.current) return
    startingRef.current = true
    setStarting(true)
    if (event && event.currentTarget) event.currentTarget.blur()
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    /* Sblocca Web Audio subito nel gesture click, poi sincronizza introStage & film
       dentro lo stesso tick di requestAnimationFrame (zero 1-frame flash su EARTH OS). */
    if (onStartRef.current) onStartRef.current(withAudio)
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0
      setIntroStage('film')
    })
  }, [])

  useEffect(() => {
    if (phase === 'film') {
      doneRef.current = false
      startingRef.current = false
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    } else if (phase === 'gate') {
      startingRef.current = false
    }
  }, [phase])

  /* Esc: nel gate avvia subito senza audio; nel film chiude la sequenza. */
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      if (phase === 'gate') begin(false)
      else finishFilm()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [phase, begin, finishFilm])

  const activeStage = phase === 'film' || introStage === 'film' ? 'film' : 'gate'

  return (
    <div
      className={`intro-loader intro-loader--${activeStage}${starting ? ' is-starting' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={intro.label}
    >
      <div className="intro-loader__grain" aria-hidden="true" />
      <div className="intro-loader__bars" aria-hidden="true">
        <span className="intro-loader__bar intro-loader__bar--top" />
        <span className="intro-loader__bar intro-loader__bar--bottom" />
      </div>

      {/* Contenitore unico continuo tra Gate e Film: EARTH OS e NO RESET FOR EARTH
          non si smontano e mantengono le stesse coordinate al click (zero flicker). */}
      <div className="intro-loader__center">
        <div className={activeStage === 'film' ? 'intro-loader__film' : 'intro-loader__gate-head'} aria-hidden={activeStage === 'film'}>
          <BrandLogo className={`intro-loader__brand intro-loader__brand--${activeStage}`} mark={false} />
          <p className="intro-loader__mono">{intro.mono}</p>
        </div>

        <div className="intro-loader__gate-actions" inert={activeStage === 'film'}>
            <button
              type="button"
              className="intro-loader__start"
              onPointerMove={onGlassMove}
              onClick={(event) => begin(true, event)}
            >
              <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path d="M4 8v4h3l4 3V5L7 8H4Z" fill="currentColor" />
                <path
                  d="M13.8 7.2a4 4 0 0 1 0 5.6M16 5a7 7 0 0 1 0 10"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
              {replay ? intro.gateRestart : intro.gateStart}
            </button>
            <button type="button" className="intro-loader__mute" onClick={(event) => begin(false, event)}>
              {intro.gateNoAudio}
            </button>
        </div>
      </div>

      {activeStage === 'film' && (
        <button className="intro-loader__skip" type="button" onClick={() => onSkip && onSkip()}>
          {intro.skip}
        </button>
      )}
    </div>
  )
}
