import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Close, CrossMark } from './icons.jsx'
import { useLanguage } from '../i18n/useLanguage.js'
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.js'
import useGlassSheen from '../hooks/useGlassSheen.js'
import {
  playCorrect,
  playQuizHover,
  playQuizNext,
  playSummary,
  playUiPress,
  playWrong,
  setQuizModalOpen,
} from '../lib/soundEngine.js'
import './ImpactQuiz.css'

/* Earth OS Mini-Quiz (60s): card unica in vetro scuro, una domanda alla volta,
   spiegazione con fonte e riepilogo editoriale. */
const QUIZ_SECONDS = 60
const SCORE_COUNT_MS = 900

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/* Evidenzia la parola chiave della domanda in blu ghiaccio. */
function renderQuestion(text, keywords) {
  const words = (keywords || []).filter(Boolean)
  if (!words.length) return text
  const regex = new RegExp(`(${words.map(escapeRegex).join('|')})`, 'i')
  const parts = text.split(regex)
  return parts.map((part, index) =>
    regex.test(part) && part.toLowerCase() !== text.toLowerCase() ? (
      <em
        key={`${part}-${index}`}
        className={`quiz__kw${/^[?!.,;:]/.test(parts[index + 1] || '') ? ' quiz__kw--end' : ''}`}
      >
        {part}
      </em>
    ) : (
      part
    ),
  )
}

export default function ImpactQuiz() {
  const { t } = useLanguage()
  const quiz = t.quiz
  const reduced = usePrefersReducedMotion()
  const questions = quiz.questions
  const total = questions.length

  const [open, setOpen] = useState(false)
  const [step, setStep] = useState(0)
  const [picked, setPicked] = useState(null)
  const [score, setScore] = useState(0)
  const [done, setDone] = useState(false)
  const [remaining, setRemaining] = useState(QUIZ_SECONDS)
  const [displayScore, setDisplayScore] = useState(0)
  const { onGlassMove } = useGlassSheen()
  const deadlineRef = useRef(0)
  const closeRef = useRef(null)
  const launcherRef = useRef(null)
  const backdropRef = useRef(null)
  const scrollRef = useRef(null)
  const closingRef = useRef(false)

  /* Chiusura con una breve dissolvenza (immediata con reduced-motion). */
  const close = useCallback(() => {
    if (closingRef.current) return
    playUiPress()
    const finish = () => {
      closingRef.current = false
      setOpen(false)
      if (launcherRef.current) launcherRef.current.focus()
    }
    const node = backdropRef.current
    if (!node || reduced || !node.animate) {
      finish()
      return
    }
    closingRef.current = true
    node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'ease-out', fill: 'forwards' })
      .finished.then(finish, finish)
  }, [reduced])

  const start = () => {
    playQuizNext()
    setStep(0)
    setPicked(null)
    setScore(0)
    setDone(false)
    setDisplayScore(0)
    setRemaining(QUIZ_SECONDS)
    deadlineRef.current = Date.now() + QUIZ_SECONDS * 1000
    setOpen(true)
  }

  /* Countdown unico di 60s per tutto il quiz; a 0 si chiude con il riepilogo. */
  useEffect(() => {
    if (!open || done) return undefined
    const id = window.setInterval(() => {
      const left = Math.max(0, (deadlineRef.current - Date.now()) / 1000)
      setRemaining(left)
      if (left <= 0) {
        setDone(true)
        playSummary()
      }
    }, 200)
    return () => window.clearInterval(id)
  }, [open, done])

  /* Riepilogo: count-up del punteggio (istantaneo con reduced-motion). */
  useEffect(() => {
    if (!open || !done || reduced) return undefined
    let rafId = 0
    let startTime = 0
    const tick = (now) => {
      if (!startTime) startTime = now
      const progress = Math.min((now - startTime) / SCORE_COUNT_MS, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      setDisplayScore(score * eased)
      if (progress < 1) rafId = requestAnimationFrame(tick)
    }
    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [open, done, score, reduced])

  const pick = useCallback(
    (index) => {
      if (picked !== null || done) return
      const current = questions[step]
      if (!current || index < 0 || index >= current.options.length) return
      const isRight = index === current.answer
      setPicked(index)
      if (isRight) {
        setScore((value) => value + 1)
        playCorrect()
      } else {
        playWrong()
      }
    },
    [picked, done, questions, step],
  )

  const next = useCallback(() => {
    if (picked === null) return
    playQuizNext()
    if (step >= total - 1) {
      setDone(true)
      playSummary()
      return
    }
    setStep((value) => value + 1)
    setPicked(null)
  }, [picked, step, total])

  /* Focus iniziale sul pulsante di chiusura all'apertura del modale. */
  useEffect(() => {
    if (!open) return
    if (closeRef.current) closeRef.current.focus()
  }, [open])

  /* La pagina dietro non scorre finche' il quiz e' aperto. */
  useEffect(() => {
    if (!open) return undefined
    const root = document.documentElement
    root.classList.add('is-quiz-open')
    return () => root.classList.remove('is-quiz-open')
  }, [open])

  /* Finestre basse: domanda nuova dall'alto, dopo la risposta si vede "Avanti". */
  useEffect(() => {
    const node = scrollRef.current
    if (!node) return
    node.scrollTo({ top: picked === null || done ? 0 : node.scrollHeight, behavior: reduced ? 'auto' : 'smooth' })
  }, [step, done, picked, reduced])

  /* Musica leggermente in sottofondo (×0.72) mentre il modale Quiz è aperto. */
  useEffect(() => {
    setQuizModalOpen(open)
    return () => setQuizModalOpen(false)
  }, [open])

  /* Tastiera: Esc chiude, 1–4 risponde, Invio prosegue. */
  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        close()
        return
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (done) return
      if (['1', '2', '3', '4'].includes(event.key)) {
        event.preventDefault()
        pick(Number(event.key) - 1)
        return
      }
      if (event.key === 'Enter' && picked !== null) {
        event.preventDefault()
        next()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, done, picked, pick, next, close])

  const question = questions[Math.min(step, total - 1)]
  const seconds = Math.ceil(remaining)
  const shownScore = reduced ? score : Math.round(displayScore)
  const ringProgress = reduced ? score / total : displayScore / total
  const tier = score >= total - 1 ? 'high' : score >= Math.ceil(total / 2) ? 'mid' : 'low'
  const resultTitle =
    tier === 'high' ? quiz.resultGood : tier === 'mid' ? quiz.resultMid : quiz.resultLow
  const progress = done ? 1 : (step + (picked !== null ? 1 : 0.15)) / total
  const isRight = picked === question.answer

  return (
    <div className="quiz">
      <button
        ref={launcherRef}
        type="button"
        className="quiz__launcher"
        onPointerMove={onGlassMove}
        onClick={start}
      >
        <span className="quiz__launcher-dot" aria-hidden="true" />
        {quiz.open}
      </button>

      {open &&
        createPortal(
          <div ref={backdropRef} className="quiz__backdrop" role="presentation" onClick={close} data-lenis-prevent>
            <div
              className="quiz__modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="quiz-title"
              onClick={(event) => event.stopPropagation()}
            >
              <div ref={scrollRef} className="quiz__scroll">
                <header className="quiz__top">
                  <p id="quiz-title" className="quiz__title">
                    {quiz.title}
                  </p>
                  <div className="quiz__meta">
                    {!done && (
                      <>
                        <span
                          className={`quiz__timer${seconds <= 15 ? ' is-low' : ''}`}
                          aria-label={`${quiz.time}: ${seconds}s`}
                        >
                          {seconds}s
                        </span>
                        <span
                          className="quiz__count"
                          aria-label={quiz.progress
                            .replace('{current}', String(step + 1))
                            .replace('{total}', String(total))}
                        >
                          {String(step + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
                        </span>
                      </>
                    )}
                    <button ref={closeRef} type="button" className="quiz__close" aria-label={quiz.close} onClick={close}>
                      <Close />
                    </button>
                  </div>
                </header>

                <div className="quiz__hairline" aria-hidden="true">
                  <span style={{ transform: `scaleX(${progress})` }} />
                  <i style={{ transform: `translateX(${(progress - 1) * 100}%)` }} />
                </div>

                {done ? (
                  <div className="quiz__result">
                    {remaining <= 0 && <p className="quiz__timeup">{quiz.timeUp}</p>}
                    <div className="quiz__ring">
                      <svg viewBox="0 0 180 180" aria-hidden="true">
                        <circle className="quiz__ring-track" cx="90" cy="90" r="84" />
                        <circle
                          className="quiz__ring-value"
                          cx="90"
                          cy="90"
                          r="84"
                          pathLength="100"
                          style={{ strokeDashoffset: 100 - ringProgress * 100, opacity: ringProgress > 0 ? 1 : 0 }}
                        />
                      </svg>
                      <p className="quiz__score">
                        <strong>{shownScore}</strong>
                        <span>/ {total}</span>
                      </p>
                    </div>
                    <p className="quiz__score-label">{quiz.scoreLabel}</p>
                    <p className="quiz__result-title">{resultTitle}</p>
                    <p className="quiz__action">{quiz.action}</p>
                    <div className="quiz__result-actions">
                      <button type="button" className="quiz__btn quiz__btn--primary" onClick={start}>
                        {quiz.retry}
                      </button>
                      <button type="button" className="quiz__btn" onClick={close}>
                        {quiz.back}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="quiz__body" key={step}>
                    <p className="quiz__question">{renderQuestion(question.q, quiz.keywords)}</p>

                    <div className="quiz__options" role="group">
                      {question.options.map((option, index) => {
                        const isAnswer = index === question.answer
                        const isPicked = index === picked
                        let stateClass = ''
                        if (picked !== null) {
                          if (isAnswer) stateClass = ' is-correct'
                          else if (isPicked) stateClass = ' is-wrong'
                          else stateClass = ' is-muted'
                        }
                        return (
                          <button
                            key={option}
                            type="button"
                            className={`quiz__option${stateClass}`}
                            disabled={picked !== null}
                            onPointerEnter={(event) => {
                              if (event.pointerType !== 'touch' && picked === null) playQuizHover()
                            }}
                            onClick={() => pick(index)}
                          >
                            <span className="quiz__option-key" aria-hidden="true">
                              {String.fromCharCode(65 + index)}
                            </span>
                            <span>{option}</span>
                            <span className="quiz__option-mark" aria-hidden="true">
                              {picked !== null && isAnswer && <Check />}
                              {picked !== null && isPicked && !isAnswer && <CrossMark />}
                            </span>
                          </button>
                        )
                      })}
                    </div>

                    <div className="quiz__feedback" aria-live="polite">
                      {picked !== null && (
                        <div className={`quiz__explain${isRight ? '' : ' is-wrong'}`}>
                          <p className="quiz__verdict">{isRight ? quiz.correct : quiz.wrong}</p>
                          <p className="quiz__note">{question.note}</p>
                          <p className="quiz__source">
                            {quiz.sourceLabel}: {question.source}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="quiz__footer">
                      <button
                        type="button"
                        className="quiz__btn quiz__btn--primary"
                        disabled={picked === null}
                        onClick={next}
                      >
                        {step >= total - 1 ? quiz.finish : quiz.next}
                        <span aria-hidden="true">→</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}
