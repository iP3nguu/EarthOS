import { Fragment, useEffect, useRef, useState } from 'react'
import { ArrowUp } from './icons.jsx'
import BrandLogo from './BrandLogo.jsx'
import FashionCalculator from './FashionCalculator.jsx'
import ImpactQuiz from './ImpactQuiz.jsx'
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.js'
import { useMagnetic } from '../hooks/useMagnetic.js'
import useGlassSheen from '../hooks/useGlassSheen.js'
import { useLanguage } from '../i18n/useLanguage.js'
import { formatFigure, formatPercent } from '../i18n/translations.js'
import { playUiPress } from '../lib/soundEngine.js'
import './Sections.css'

/* Tilt 3D discreto (max 3,5°) + riflesso che segue il puntatore. */
const TILT_MAX = 3.5
const COUNT_DURATION = 520

const CHAPTER_ORDER = ['tech', 'fashion', 'oceani']

function useTilt() {
  const ref = useRef(null)
  const rafRef = useRef(0)
  const pointerRef = useRef({ lx: 50, ly: 20, x: 0, y: 0, reduced: false })

  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
  }, [])

  const onPointerMove = (event) => {
    if (event.pointerType === 'touch') return
    const node = ref.current
    if (!node) return
    const rect = node.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const localX = (event.clientX - rect.left) / rect.width
    const localY = (event.clientY - rect.top) / rect.height
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    pointerRef.current = {
      lx: localX * 100,
      ly: localY * 100,
      x: Math.max(-1, Math.min(1, localX * 2 - 1)),
      y: Math.max(-1, Math.min(1, localY * 2 - 1)),
      reduced,
    }
    node.classList.add('is-spotlit')
    if (!reduced) node.classList.add('is-tilting')
    if (rafRef.current) return
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0
      const current = ref.current
      if (!current) return
      const { lx, ly, x: px, y: py, reduced: isReduced } = pointerRef.current
      const mx = `${lx.toFixed(1)}%`
      const my = `${ly.toFixed(1)}%`
      current.style.setProperty('--spot-x', mx)
      current.style.setProperty('--spot-y', my)
      current.style.setProperty('--mx', mx)
      current.style.setProperty('--my', my)
      if (isReduced) return
      current.style.setProperty('--tilt-x', `${(-py * TILT_MAX).toFixed(2)}deg`)
      current.style.setProperty('--tilt-y', `${(px * TILT_MAX).toFixed(2)}deg`)
      current.style.setProperty('--glare-x', `${((px + 1) * 50).toFixed(1)}%`)
      current.style.setProperty('--glare-y', `${((py + 1) * 50).toFixed(1)}%`)
    })
  }

  const onPointerLeave = () => {
    const node = ref.current
    if (!node) return
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }
    node.classList.remove('is-tilting')
    node.classList.remove('is-spotlit')
    node.style.setProperty('--tilt-x', '0deg')
    node.style.setProperty('--tilt-y', '0deg')
  }

  return { targetRef: ref, onPointerMove, onPointerLeave }
}

/* Spotlight morbido + bordo speculare Liquid Glass con throttling rAF (card azione 01–04). */
function useSpotlight() {
  const ref = useRef(null)
  const rafRef = useRef(0)
  const coordsRef = useRef({ x: 0, y: 0 })

  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
  }, [])

  const onPointerMove = (event) => {
    if (event.pointerType === 'touch') return
    if (!ref.current) return
    coordsRef.current.x = event.clientX
    coordsRef.current.y = event.clientY
    if (rafRef.current) return
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0
      const node = ref.current
      if (!node) return
      const rect = node.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      const mx = `${(((coordsRef.current.x - rect.left) / rect.width) * 100).toFixed(1)}%`
      const my = `${(((coordsRef.current.y - rect.top) / rect.height) * 100).toFixed(1)}%`
      node.style.setProperty('--spot-x', mx)
      node.style.setProperty('--spot-y', my)
      node.style.setProperty('--mx', mx)
      node.style.setProperty('--my', my)
      node.classList.add('is-spotlit')
    })
  }

  const onPointerLeave = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }
    const node = ref.current
    if (node) node.classList.remove('is-spotlit')
  }

  return { targetRef: ref, onPointerMove, onPointerLeave }
}

/* Reveal di capitolo: un solo IntersectionObserver per sezione (soglia bassa),
   i blocchi interni entrano in stagger sincrono con la classe .chapter__rise:
   così non compare mai prima la sola barretta dell'header senza il contenuto. */
function StageReveal({ children }) {
  const ref = useRef(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const node = ref.current
    if (!node) return undefined

    if (typeof IntersectionObserver === 'undefined') {
      const frame = requestAnimationFrame(() => setVisible(true))
      return () => cancelAnimationFrame(frame)
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (entry && entry.isIntersecting) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { threshold: 0.03, rootMargin: '0px 0px -5% 0px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={ref} className={`chapter__stage${visible ? ' is-visible' : ''}`}>
      {children}
    </div>
  )
}

/* Blocco con ingresso editoriale in stagger (opacity + translate, zero blur). */
function Rise({ children, className = '', delay = 0 }) {
  const classes = ['chapter__rise', className].filter(Boolean).join(' ')
  const style = delay ? { '--reveal-delay': `${delay}ms` } : undefined
  return (
    <div className={classes} style={style}>
      {children}
    </div>
  )
}

/* Slogan da dizionario: righe separate da <br/>, porzioni { em } in corsivo colorato. */
function Slogan({ lines }) {
  return lines.map((segments, lineIndex) => (
    <Fragment key={lineIndex}>
      {lineIndex > 0 && <br />}
      {segments.map((segment, segIndex) =>
        segment.em ? (
          <em key={segIndex}>{segment.em}</em>
        ) : (
          <Fragment key={segIndex}>{segment.text}</Fragment>
        ),
      )}
    </Fragment>
  ))
}

function ChapterHead({ number, kicker, sub, centered = false }) {
  return (
    <Rise className={`chapter__head${centered ? ' chapter__head--centered' : ''}`}>
      <span className="chapter__num">{number}</span>
      {!centered && <span className="chapter__rule" aria-hidden="true" />}
      <span className="chapter__kicker">{kicker}</span>
      <span className="chapter__sub">{sub}</span>
    </Rise>
  )
}

/* Count-up rapido max 0.55 s con easeOutExpo: parte appena la card è al 20% nel viewport.
   Valori esatti con reduced-motion; separatori legati alla lingua (2.700 L IT / 2,700 L EN). */
function Figure({ figure, lang, triggerRef }) {
  const reduced = usePrefersReducedMotion()
  const target = figure.target
  const [amount, setAmount] = useState(0)

  useEffect(() => {
    if (reduced) return undefined
    const card = triggerRef && triggerRef.current
    let rafId = 0
    if (!card) {
      rafId = requestAnimationFrame(() => setAmount(target))
      return () => cancelAnimationFrame(rafId)
    }

    let start = 0
    const tick = (now) => {
      if (!start) start = now
      const progress = Math.min((now - start) / COUNT_DURATION, 1)
      const eased = progress >= 1 ? 1 : 1 - Math.pow(2, -10 * progress)
      setAmount(progress >= 1 ? target : target * eased)
      if (progress < 1) rafId = requestAnimationFrame(tick)
    }
    const run = () => {
      setAmount(0)
      rafId = requestAnimationFrame(tick)
    }

    if (typeof IntersectionObserver === 'undefined') {
      rafId = requestAnimationFrame(run)
      return () => cancelAnimationFrame(rafId)
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (entry && entry.isIntersecting) {
          observer.disconnect()
          rafId = requestAnimationFrame(run)
        }
      },
      { threshold: 0.2, rootMargin: '0px 0px -4% 0px' },
    )
    observer.observe(card)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(rafId)
    }
  }, [reduced, target, triggerRef])

  const shown = reduced ? target : amount
  return <span className="figure">{formatFigure(figure, shown, lang)}</span>
}

/* Titolo azione: tiene uniti i termini con trattino (es. "single-use") su una sola riga. */
function ActionTitle({ text }) {
  return text.split(/(single-use)/gi).map((part, index) =>
    /^single-use$/i.test(part) ? (
      <span key={index} className="action-card__nowrap">
        {part}
      </span>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  )
}

function ActionCard({ action, number }) {
  const { targetRef, onPointerMove, onPointerLeave } = useSpotlight()
  return (
    <article
      ref={targetRef}
      className="action-card tilt-card"
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onPointerCancel={onPointerLeave}
    >
      <span className="sheen" aria-hidden="true" />
      <span className="spotlight" aria-hidden="true" />
      <span className="action-card__num" aria-hidden="true">{number}</span>
      <span className="action-card__rule" aria-hidden="true" />
      <p className="action-card__track">{action.track}</p>
      <h3 className="action-card__title">
        <ActionTitle text={action.title} />
      </h3>
      <p className="action-card__text">{action.text}</p>
    </article>
  )
}

function DataCard({ card, wide = false, chapterId = '' }) {
  const { t, lang } = useLanguage()
  const { targetRef, onPointerMove, onPointerLeave } = useTilt()
  const cardRef = useRef(null)
  const setCard = (node) => {
    targetRef.current = node
    cardRef.current = node
  }

  return (
    <article
      ref={setCard}
      className={`data-card tilt-card${wide ? ' data-card--wide' : ''}`}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onPointerCancel={onPointerLeave}
    >
      <span className="sheen" aria-hidden="true" />
      <span className="spotlight" aria-hidden="true" />

      <div className="data-card__top">
        <span className="data-card__tag">{t.chapters.cardTag}</span>
      </div>

      {card.figureNote && <p className="data-card__note">{card.figureNote}</p>}
      <p className="data-card__value">
        <Figure figure={card.figure} lang={lang} triggerRef={cardRef} />
      </p>
      <p className="data-card__label">{card.label}</p>

      {chapterId === 'fashion' && card.calculator && <FashionCalculator />}

      {card.meter && (
        <div className="data-card__meter">
          <div className="data-card__meter-head">
            <span>{card.meter.label}</span>
            <strong>{formatPercent(card.meter.value, lang)}</strong>
          </div>
          <div className="data-card__meter-track" aria-hidden="true">
            <span style={{ width: `${card.meter.value}%` }} />
          </div>
        </div>
      )}

      {card.facts && (
        <ul className="data-card__facts">
          {card.facts.map((fact, index) => (
            <li key={index}>
              <span className="data-card__dot" aria-hidden="true" />
              <span className="data-card__fact">{fact}</span>
            </li>
          ))}
        </ul>
      )}

      <p className="data-card__source">{card.source}</p>
    </article>
  )
}

export default function Sections({ active = null, onReplayIntro = null }) {
  const { t } = useLanguage()
  const { targetRef: gretaRef, onPointerMove: onGretaMove, onPointerLeave: onGretaLeave } = useTilt()
  const {
    targetRef: backTopRef,
    onPointerMove: onBackTopMove,
    onPointerLeave: onBackTopLeave,
  } = useMagnetic(4)
  const { onGlassMove } = useGlassSheen()

  const chapters = t.chapters
  const azione = chapters.azione
  const greta = t.greta

  return (
    <div className="chapters">
      {CHAPTER_ORDER.map((id) => {
        const chapter = chapters[id]
        const center = id === 'oceani'
        const flip = id === 'fashion'
        const isActive = active === id
        return (
          <section
            key={id}
            id={id}
            className={`chapter chapter--${id}${center ? ' chapter--center' : ''}${flip ? ' chapter--flip' : ''}${isActive ? ' is-active' : ''}`}
            aria-labelledby={`${id}-title`}
          >
            <span className="chapter__ghost" aria-hidden="true">{chapter.number}</span>

            <div className="chapter__inner">
              <StageReveal>
                <ChapterHead number={chapter.number} kicker={chapter.kicker} sub={chapter.sub} centered={center} />

                {center ? (
                  <div className="oceani__intro">
                    <div className="oceani__copy">
                      <Rise delay={70}>
                        <h2 id={`${id}-title`} className="chapter__slogan oceani__slogan">
                          <Slogan lines={chapter.slogan} />
                        </h2>
                      </Rise>

                      <Rise delay={150}>
                        <p className="chapter__body oceani__body">{chapter.body}</p>
                      </Rise>
                    </div>

                    <Rise className="oceani__data" delay={240}>
                      <DataCard card={chapter.card} chapterId={id} wide />
                    </Rise>
                  </div>
                ) : (
                  <div className="chapter__grid">
                    <div className="chapter__copy">
                      <Rise delay={70}>
                        <h2 id={`${id}-title`} className="chapter__slogan">
                          <Slogan lines={chapter.slogan} />
                        </h2>
                      </Rise>

                      <Rise delay={150}>
                        <p className="chapter__body">{chapter.body}</p>
                      </Rise>
                    </div>

                    <Rise className="chapter__data" delay={240}>
                      <DataCard card={chapter.card} chapterId={id} />
                    </Rise>
                  </div>
                )}
              </StageReveal>
            </div>
          </section>
        )
      })}

      {/* 04 — Azione: la voce di Greta Thunberg e quattro gesti concreti. */}
      <section
        id="azione"
        className={`chapter chapter--azione${active === 'azione' ? ' is-active' : ''}`}
        aria-labelledby="azione-title"
      >
        <span className="chapter__ghost" aria-hidden="true">{azione.number}</span>

        <div className="chapter__inner">
          <StageReveal>
            <ChapterHead number={azione.number} kicker={azione.kicker} sub={azione.sub} centered />

            <div className="azione__intro">
              <Rise delay={70}>
                <h2 id="azione-title" className="chapter__slogan azione__slogan">
                  <Slogan lines={azione.slogan} />
                </h2>
              </Rise>

              <Rise delay={150}>
                <p className="chapter__body azione__body">{azione.body}</p>
              </Rise>
            </div>

            <Rise delay={100}>
              <figure
                className="greta tilt-card"
                ref={gretaRef}
                onPointerMove={onGretaMove}
                onPointerLeave={onGretaLeave}
                onPointerCancel={onGretaLeave}
              >
                <span className="sheen" aria-hidden="true" />
                <p className="greta__tag">{greta.tag}</p>
                <blockquote className="greta__quote">
                  <p className="greta__quote-text">
                    <Slogan lines={[greta.quote]} />
                  </p>
                </blockquote>
                <figcaption className="greta__source">{greta.source}</figcaption>
              </figure>
            </Rise>

            <Rise delay={130}>
              <ImpactQuiz />
            </Rise>

            <div className="actions">
              {t.actions.map((action, index) => {
                const number = String(index + 1).padStart(2, '0')
                return (
                  <Rise key={`${action.track}-${index}`} className="actions__item" delay={120 + index * 80}>
                    <ActionCard action={action} number={number} />
                  </Rise>
                )
              })}
            </div>

            <Rise className="azione__outro" delay={160}>
              <p className="azione__outro-line">
                <Slogan lines={[t.outro.line]} />
              </p>
              <a
                ref={backTopRef}
                className="btn btn--light azione__top"
                href="#top"
                onPointerMove={(event) => {
                  onBackTopMove(event)
                  onGlassMove(event)
                }}
                onPointerLeave={onBackTopLeave}
                onClick={() => playUiPress()}
              >
                {t.outro.backTop}
                <span className="btn__icon" aria-hidden="true">
                  <ArrowUp />
                </span>
              </a>
            </Rise>
          </StageReveal>
        </div>
      </section>

      <footer className="site-footer">
        <div className="site-footer__inner">
          <a className="site-footer__brand" href="#top" aria-label={t.a11y.brandHome}>
            <BrandLogo />
          </a>
          <p className="site-footer__meta">{t.footer.meta}</p>
          <p className="site-footer__note">{t.footer.note}</p>
          <button
            type="button"
            className="site-footer__replay"
            onClick={() => {
              playUiPress()
              if (onReplayIntro) onReplayIntro()
            }}
          >
            {t.footer.replay}
          </button>
        </div>
      </footer>
    </div>
  )
}
