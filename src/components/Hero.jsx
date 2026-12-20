import { useEffect, useRef } from 'react'
import { ArrowDown } from './icons.jsx'
import { useLanguage } from '../i18n/useLanguage.js'
import { useWordCycle } from '../hooks/useWordCycle.js'
import { useMagnetic } from '../hooks/useMagnetic.js'
import useGlassSheen from '../hooks/useGlassSheen.js'
import { HERO_WORDS } from '../i18n/translations.js'
import { playUiPress } from '../lib/soundEngine.js'
import MultilingualHeroWord, { WordModeBar } from './MultilingualHeroWord.jsx'
import './Hero.css'

export default function Hero({ ready = true, cinematic = false }) {
  const { lang, t } = useLanguage()
  const hero = t.hero
  const cycle = useWordCycle(ready, lang)
  const {
    targetRef: ctaRef,
    onPointerMove: onCtaMove,
    onPointerLeave: onCtaLeave,
  } = useMagnetic(4)
  const { onGlassMove } = useGlassSheen()
  const titleRef = useRef(null)

  /* Quando il titolo si e' assestato passa una sola lama di luce sulle lettere. */
  useEffect(() => {
    if (!ready || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    let sweep = null
    const timer = window.setTimeout(() => {
      const visual = titleRef.current
      if (!visual) return
      sweep = document.createElement('span')
      sweep.className = 'hero__sweep'
      sweep.setAttribute('aria-hidden', 'true')
      sweep.appendChild(visual.cloneNode(true))
      sweep.addEventListener('animationend', (event) => {
        if (event.target === sweep) sweep.remove()
      })
      visual.parentNode.appendChild(sweep)
    }, 1450)
    return () => {
      window.clearTimeout(timer)
      if (sweep) sweep.remove()
    }
  }, [ready])
  const current = HERO_WORDS[cycle.index] || HERO_WORDS[0]
  /* Etichetta "Preview" discreta ogni volta che la parola mostrata è in una lingua
     diversa dalla lingua UI (IT/EN), sia in ciclo sia in pausa su una modalità esterna. */
  const showLang = current.lang !== lang
  /* Sottotitolo sempre nella lingua attiva del sito (IT/EN): quando la parola multilingua
     ruota come preview artistica, sottotitolo, CTA e Navbar restano coerenti tra loro. */
  const subtitle = hero.subtitle

  return (
    <section id="top" className={`hero${ready ? ' is-ready' : ''}${cinematic ? ' hero--cine' : ''}`} aria-labelledby="hero-title">
      <div className="hero__inner">
        <h1 id="hero-title" className="hero__title" aria-label={hero.titleAria}>
          <span ref={titleRef} className="hero__title-visual" aria-hidden="true">
            <span className="hero__line hero__line--lead">{hero.line1}</span>
            <span className="hero__line hero__line--sub">
              {current.pre && (
                <span key={`pre-${current.lang}`} className="hero__pre" lang={current.lang}>
                  {current.pre}
                </span>
              )}
              <span className="hero__word">
                <MultilingualHeroWord
                  index={cycle.index}
                  mode={cycle.mode}
                  cycle={cycle.cycle}
                  reduced={cycle.reduced}
                />
              </span>
              {showLang && (
                <span
                  key={`${current.lang}-${cycle.index}`}
                  className="hero__lang"
                  lang={current.lang}
                >
                  Preview · {current.lang.toUpperCase()}
                </span>
              )}
            </span>
          </span>
        </h1>

        <p className="hero__sub" lang={lang}>
          {subtitle}
        </p>

        <a
          ref={ctaRef}
          className="btn btn--light hero__cta"
          href="#tech"
          onPointerMove={(event) => {
            onCtaMove(event)
            onGlassMove(event)
          }}
          onPointerLeave={onCtaLeave}
          onClick={() => playUiPress()}
        >
          {hero.cta}
          <span className="btn__icon" aria-hidden="true">
            <ArrowDown />
          </span>
        </a>

        <WordModeBar
          mode={cycle.mode}
          cycling={cycle.cycling}
          onSelect={cycle.selectMode}
          onOpen={cycle.startCycle}
          onPause={cycle.stopCycle}
        />
      </div>
    </section>
  )
}
