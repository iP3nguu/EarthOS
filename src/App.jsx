import { useCallback, useEffect, useRef, useState } from 'react'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import EarthBackground from './components/EarthBackground.jsx'
import IntroLoader, { INTRO_FILM_MS, INTRO_NAV_MS, INTRO_REVEAL_MS } from './components/IntroLoader.jsx'
import AudioNudge from './components/AudioNudge.jsx'
import Navbar from './components/Navbar.jsx'
import ChapterRail from './components/ChapterRail.jsx'
import Hero from './components/Hero.jsx'
import Sections from './components/Sections.jsx'
import { useLanguage } from './i18n/useLanguage.js'
import { NAVIGATE_EVENT, useSectionSpy } from './hooks/useSectionSpy.js'
import { markIntroSeen, prefersReducedMotion, shouldPlayIntro } from './lib/intro.js'
import {
  playChapterSound,
  playChapterWhoosh,
  prepareAudio,
  silenceGate,
  startCinemaAudio,
  startGateAudio,
} from './lib/soundEngine.js'

/* Ripristino scroll manuale: ricaricando su #tech l'intro parte sempre da scrollY 0
   e atterra pulita sulla Hero, mai tagliata sul capitolo. */
if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
  window.history.scrollRestoration = 'manual'
}

/* Scroll vellutato con Lenis (rispetta prefers-reduced-motion) e ancore interne fluide. */
function useSmoothScroll() {
  const lenisRef = useRef(null)

  useEffect(() => {
    const lenis = new Lenis({
      autoRaf: true,
      lerp: 0.09,
      smoothWheel: true,
      syncTouch: false,
      wheelMultiplier: 1,
      touchMultiplier: 1.4,
      anchors: false,
      overscroll: true,
      autoResize: true,
    })
    lenisRef.current = lenis

    const onClick = (event) => {
      if (event.defaultPrevented || event.button !== 0) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const element = event.target instanceof Element ? event.target : null
      const anchor = element ? element.closest('a[href]') : null
      if (!anchor) return

      const url = new URL(anchor.href, window.location.href)
      if (
        url.origin !== window.location.origin ||
        url.pathname !== window.location.pathname ||
        !url.hash
      ) {
        return
      }

      const id = decodeURIComponent(url.hash.slice(1))
      const target = document.getElementById(id)
      if (!target && id !== 'top') return

      event.preventDefault()
      /* Evita doppio pushState / hash-jump nativo: useSectionSpy aggiorna l'URL a scroll stabilizzato. */
      if (target && target.hasAttribute('tabindex')) target.focus({ preventScroll: true })
      /* Scroll-spy: lock sul target da subito; Lenis legge già scroll-margin-top dal CSS
         (nessun offset extra negativo per evitare doppio salto e rimbalzo #tech ↔ #top). */
      window.dispatchEvent(new CustomEvent(NAVIGATE_EVENT, { detail: { hash: url.hash, phase: 'start' } }))
      lenis.scrollTo(id === 'top' ? 0 : target, {
        offset: 0,
        onComplete: () => {
          window.dispatchEvent(new CustomEvent(NAVIGATE_EVENT, { detail: { hash: url.hash, phase: 'end' } }))
        },
      })
    }

    document.addEventListener('click', onClick)
    return () => {
      document.removeEventListener('click', onClick)
      lenisRef.current = null
      lenis.destroy()
    }
  }, [])

  return lenisRef
}

export default function App() {
  const { lang, t } = useLanguage()
  const lenisRef = useSmoothScroll()
  const { active } = useSectionSpy()
  /* Fasi intro: gate (Terra scura + "Avvia esperienza") → film (dolly-in ~3s,
     a 2.85s navbar e Hero entrano in stagger, a 3.1s il loader smonta) → done.
     1 click sul gate sblocca Web Audio e fa partire il film da 0.0s, in sincronia.
     reveal=true sblocca navbar, rail e Hero. */
  const [intro, setIntro] = useState(() => {
    const play = shouldPlayIntro()
    return { stage: play ? 'gate' : 'done', reveal: !play, nav: !play }
  })
  const introLocked = intro.stage !== 'done'
  /* La Hero usa l'arrivo "da film" solo se ci si arriva dal Gate. */
  const [cinematic, setCinematic] = useState(false)
  const [replaying, setReplaying] = useState(false)
  const [isReplay, setIsReplay] = useState(false)
  const [replayKey, setReplayKey] = useState(0)
  const prevActiveRef = useRef(null)

  /* Sul Gate il tema suona gia' basso (se il browser lo permette). */
  useEffect(() => {
    prepareAudio({ startMuted: prefersReducedMotion() })
    if (shouldPlayIntro() && !prefersReducedMotion()) startGateAudio()
  }, [])

  /* Whoosh quando la Terra ruota fra i capitoli. */
  useEffect(() => {
    const order = ['tech', 'fashion', 'oceani', 'azione']
    const prev = prevActiveRef.current
    if (active && prev && active !== prev && order.includes(active) && order.includes(prev)) {
      playChapterWhoosh(order.indexOf(active) > order.indexOf(prev) ? 1 : -1)
    }
    /* Anche il primo capitolo dopo la Hero ha la sua firma sonora. */
    if (active !== prev && order.includes(active)) playChapterSound(active)
    prevActiveRef.current = active
  }, [active])

  /* Film in auto-play: a 3.05s entra il titolo, a 3.95s la Navbar, a 4.55s il loader smonta. */
  useEffect(() => {
    if (intro.stage !== 'film') return undefined
    markIntroSeen()
    const revealTimer = window.setTimeout(
      () => setIntro((prev) => (prev.stage === 'film' ? { ...prev, reveal: true } : prev)),
      INTRO_REVEAL_MS,
    )
    const navTimer = window.setTimeout(
      () => setIntro((prev) => (prev.stage === 'film' ? { ...prev, nav: true } : prev)),
      INTRO_NAV_MS,
    )
    const doneTimer = window.setTimeout(
      () => setIntro({ stage: 'done', reveal: true, nav: true }),
      INTRO_FILM_MS,
    )
    return () => {
      window.clearTimeout(revealTimer)
      window.clearTimeout(navTimer)
      window.clearTimeout(doneTimer)
    }
  }, [intro.stage])

  /* Click sul gate: audio (se scelto) sbloccato subito sul gesture, transizione
     sincronizzata via requestAnimationFrame insieme allo stato CSS di IntroLoader. */
  const startFilm = useCallback((withAudio) => {
    if (withAudio) startCinemaAudio()
    else silenceGate()
    markIntroSeen()
    window.scrollTo(0, 0)
    setCinematic(true)
    requestAnimationFrame(() => {
      setIntro({ stage: 'film', reveal: false, nav: false })
    })
  }, [])

  const leaveFilm = useCallback(() => {
    setCinematic(false)
    window.scrollTo(0, 0)
    setIntro({ stage: 'done', reveal: true, nav: true })
  }, [])

  const skipIntro = useCallback(() => {
    setCinematic(false)
    markIntroSeen()
    window.scrollTo(0, 0)
    setIntro({ stage: 'done', reveal: true, nav: true })
  }, [])

  /* "Rivedi intro" nel footer: prima fade a nero puro 0.35s, poi reset di Gate,
     camera e scia (nuova key per pulire lo stato CSS dell'intro senza flicker). */
  const replayIntro = useCallback(() => {
    setReplaying(true)
    window.setTimeout(() => {
      if (lenisRef.current) lenisRef.current.scrollTo(0, { immediate: true })
      window.scrollTo(0, 0)
      setIsReplay(true)
      setReplayKey((value) => value + 1)
      setCinematic(false)
      setIntro({ stage: 'gate', reveal: false, nav: false })
      startGateAudio()
      window.setTimeout(() => setReplaying(false), 60)
    }, 350)
  }, [lenisRef])

  /* Scrollbar sottile: trasparente a riposo, visibile solo mentre si scorre. */
  useEffect(() => {
    const root = document.documentElement
    let timer = 0
    const onScroll = () => {
      root.classList.add('is-scrolling')
      window.clearTimeout(timer)
      timer = window.setTimeout(() => root.classList.remove('is-scrolling'), 900)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.clearTimeout(timer)
      root.classList.remove('is-scrolling')
    }
  }, [])

  /* Durante il film lo scroll è bloccato; si sblocca a film concluso. */
  useEffect(() => {
    const lenis = lenisRef.current
    const root = document.documentElement
    if (introLocked) {
      root.classList.add('is-intro-open')
      window.scrollTo(0, 0)
      if (lenis) lenis.stop()
    } else {
      root.classList.remove('is-intro-open')
      if (lenis) lenis.start()
    }
    return () => {
      root.classList.remove('is-intro-open')
    }
  }, [introLocked, lenisRef])

  return (
    <>
      <EarthBackground introPhase={intro.stage} />
      <div className={`replay-veil${replaying ? ' is-on' : ''}`} aria-hidden="true" />
      {intro.stage !== 'done' && (
        <IntroLoader
          key={`${lang}-${replayKey}`}
          phase={intro.stage}
          replay={isReplay}
          onStart={startFilm}
          onLeave={leaveFilm}
          onSkip={skipIntro}
        />
      )}
      {intro.stage === 'done' && <AudioNudge visible={intro.reveal} />}
      <a className="skip-link" href="#main">
        {t.a11y.skip}
      </a>
      <Navbar active={active} introHidden={!intro.nav} />
      <ChapterRail active={active} introHidden={!intro.nav} />
      <main id="main" tabIndex={-1}>
        <Hero ready={intro.reveal} cinematic={cinematic} />
        <Sections active={active} onReplayIntro={replayIntro} />
      </main>
    </>
  )
}
