import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { HERO_WORDS, WORD_MODES } from '../i18n/translations.js'
import { useLanguage } from '../i18n/useLanguage.js'
import { ChevronDown, Pause, Play } from './icons.jsx'
import { playNavTick } from '../lib/soundEngine.js'
import './MultilingualHeroWord.css'

/* Solo lettere: nessun simbolo grezzo (#, >, <, /) durante lo Scramble. */
const SCRAMBLE_POOL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'

function randomGlyph(pool = SCRAMBLE_POOL) {
  return pool[Math.floor(Math.random() * pool.length)] || ''
}

function randomText(length, pool = SCRAMBLE_POOL) {
  let out = ''
  for (let i = 0; i < length; i += 1) out += randomGlyph(pool)
  return out
}

/* Parola finale della Hero in 10 lingue (stile Merci), con 10 modalità lettera per lettera.
   - La larghezza del contenitore segue la misura DOM reale della parola corrente (sizer + ResizeObserver)
     e anima via CSS: il testo adiacente ("per la") scivola senza scatti di layout.
   - Un wrapper .mhw__clip con clip-path e padding calibrato contiene ogni animazione:
     nessuna modalità invade il sottotitolo o lascia frame vuoti.
   - Il sizer ha width: max-content e la larghezza di .mhw è fissata sulla parola target:
     "per la" non si sposta mai mentre le lettere dello Scramble cambiano.
   - Arabo: per mantenere le legature corsive, le modalità non-split lavorano sull'intera parola;
     Split usa due metà ritagliate dell'intera parola. Le altre 9 scritture sono lettera per lettera.
   - reduced-motion: niente ciclo automatico, niente scramble, animazioni disattivate. */
export default function MultilingualHeroWord({
  index = 0,
  mode = 'scramble',
  cycle = 0,
  reduced = false,
}) {
  const item = HERO_WORDS[index] || HERO_WORDS[0]
  const { word, script, dir, lang } = item
  /* Lingua del sito: al cambio IT | EN lo Scramble viene annullato subito e la
     parola torna intera, mai lasciata a metà (es. "per la Earth" mentre si scrive). */
  const { lang: uiLang } = useLanguage()
  const chars = Array.from(word)
  const whole = script === 'arabic' && mode !== 'split'
  const isSplitWord = script === 'arabic' && mode === 'split'
  const isSplitChars = script !== 'arabic' && mode === 'split'
  const animate = !reduced

  const sizerRef = useRef(null)
  const scrambleRefs = useRef([])
  const [width, setWidth] = useState(null)
  /* Cambio lingua IT | EN: niente scramble casuale (mai lettere tipo "VPуvK"),
     solo un crossfade pulito opacity 0 → 1 di 220ms verso la parola già finita. */
  const [langFade, setLangFade] = useState(false)
  const [syncedLang, setSyncedLang] = useState(uiLang)
  const lastScrambleLang = useRef(uiLang)
  if (syncedLang !== uiLang) {
    setSyncedLang(uiLang)
    if (!langFade) setLangFade(true)
  }

  useEffect(() => {
    lastScrambleLang.current = uiLang
    if (!langFade) return undefined
    const id = window.setTimeout(() => setLangFade(false), 240)
    return () => window.clearTimeout(id)
  }, [langFade, uiLang])

  useLayoutEffect(() => {
    const sizer = sizerRef.current
    if (!sizer) return undefined
    const measure = () => {
      const next = sizer.getBoundingClientRect().width
      if (next > 0) setWidth(Math.ceil(next * 100) / 100)
    }
    measure()
    let observer = null
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure)
      observer.observe(sizer)
    }
    window.addEventListener('resize', measure)
    const fonts = document.fonts
    if (fonts && fonts.ready) fonts.ready.then(measure, measure)
    return () => {
      if (observer) observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [index, word, script])

  const wordKey = `${index}-${cycle}-${mode}-${uiLang}`

  /* Scramble (decodifica stile NASA): ogni lettera cicla lettere casuali e si risolve in sequenza. */
  useLayoutEffect(() => {
    if (!animate || mode !== 'scramble') return undefined
    const units = whole ? [word] : Array.from(word)
    const nodes = scrambleRefs.current.slice(0, units.length)
    if (!nodes.length || nodes.some((node) => !node)) return undefined

    /* Cambio lingua del sito: nessuno scramble, la parola resta già completa. */
    if (lastScrambleLang.current !== uiLang) {
      lastScrambleLang.current = uiLang
      nodes.forEach((node, i) => {
        if (node.textContent !== units[i]) node.textContent = units[i]
      })
      return undefined
    }

    const start = performance.now()
    const resolveStart = 150
    const step = 58
    let rafId = 0
    let lastScramble = 0
    /* Solo glifi della stessa scrittura della parola: mai lettere miste rotte
       (es. "TSYBS" / "VPуvK") su CJK, cirillico, greco o arabo. */
    const localChars = Array.from(word)
    const glyphPool = script === 'latin' ? SCRAMBLE_POOL : localChars

    nodes.forEach((node) => {
      node.textContent = whole ? randomText(chars.length, glyphPool) : randomGlyph(glyphPool)
    })

    const tick = (now) => {
      const elapsed = now - start
      let pending = false
      const refresh = now - lastScramble > 44
      nodes.forEach((node, i) => {
        const resolveAt = resolveStart + i * step
        if (elapsed >= resolveAt) {
          if (node.textContent !== units[i]) node.textContent = units[i]
        } else {
          pending = true
          if (refresh) {
            node.textContent = whole ? randomText(chars.length, glyphPool) : randomGlyph(glyphPool)
          }
        }
      })
      if (pending) {
        if (refresh) lastScramble = now
        rafId = requestAnimationFrame(tick)
      } else {
        nodes.forEach((node, i) => {
          if (node.textContent !== units[i]) node.textContent = units[i]
        })
      }
    }

    rafId = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(rafId)
      /* Cancellazione immediata: nessun glifo casuale residuo a metà parola. */
      nodes.forEach((node, i) => {
        if (node && node.textContent !== units[i]) node.textContent = units[i]
      })
    }
  }, [wordKey, uiLang, animate, mode, word, whole, chars.length, script])

  const wordClass = `mhw__word ${
    whole
      ? 'mhw__word--whole'
      : isSplitWord
        ? 'mhw__word--splitword'
        : isSplitChars
          ? 'mhw__word--splitchars'
          : 'mhw__word--chars'
  }${langFade ? ' mhw__word--langfade' : ''}`

  return (
    <span
      className={`mhw${reduced ? ' mhw--reduced' : ''}`}
      style={width != null ? { width: `${width}px` } : undefined}
      role="img"
      aria-label={`Earth — ${word}`}
    >
      <span ref={sizerRef} className="mhw__sizer" data-script={script} lang={lang} dir={dir} aria-hidden="true">
        {word}
      </span>
      <span className="mhw__strut" data-script={script} aria-hidden="true">
        {'\u200B'}
      </span>

      <span className="mhw__clip" aria-hidden="true">
        <span className="mhw__stage" data-script={script} lang={lang} dir={dir}>
          {whole ? (
            <span key={wordKey} className={wordClass} data-mode={mode} data-script={script} dir={dir}>
              {mode === 'scramble' ? (
                <span
                  ref={(node) => {
                    if (node) scrambleRefs.current[0] = node
                  }}
                  className="mhw__scramble-node"
                >
                  {word}
                </span>
              ) : (
                <span className="mhw__whole-text">{word}</span>
              )}
              {mode === 'type' && (
                <span className="mhw__caret" style={{ '--n': chars.length }} aria-hidden="true" />
              )}
            </span>
          ) : isSplitWord ? (
            <span key={wordKey} className={wordClass} data-mode="split" data-script={script} dir={dir}>
              <span className="mhw__shaper">{word}</span>
              <span className="mhw__half mhw__half--top">{word}</span>
              <span className="mhw__half mhw__half--bot">{word}</span>
            </span>
          ) : isSplitChars ? (
            <span key={wordKey} className={wordClass} data-mode="split" data-script={script} dir={dir}>
              {chars.map((ch, i) => (
                <span key={`${ch}-${i}`} className="mhw__char mhw__char--split" style={{ '--i': i }}>
                  <span className="mhw__shaper">{ch}</span>
                  <span className="mhw__half mhw__half--top">{ch}</span>
                  <span className="mhw__half mhw__half--bot">{ch}</span>
                </span>
              ))}
            </span>
          ) : (
            <span key={wordKey} className={wordClass} data-mode={mode} data-script={script} dir={dir}>
              {chars.map((ch, i) => (
                <span
                  key={`${ch}-${i}`}
                  ref={
                    mode === 'scramble'
                      ? (node) => {
                          if (node) scrambleRefs.current[i] = node
                        }
                      : undefined
                  }
                  className="mhw__char"
                  style={{ '--i': i }}
                >
                  {ch}
                </span>
              ))}
              {mode === 'type' && (
                <span className="mhw__caret" style={{ '--n': chars.length }} aria-hidden="true" />
              )}
            </span>
          )}
        </span>
      </span>
    </span>
  )
}

/* Nuova dock FX centrata in basso dentro la sola Hero:
   mostra "FX · Scramble ▾" + Play/Pausa integrato; al click apre il tray delle 10 modalità
   centrato orizzontalmente sopra la dock. Aprendo si attiva il ciclo, chiudendo o con Pausa
   si ferma. La parola corrente non viene mai resettata cambiando modalità. */
/* La dock FX è uno strumento di prova: compare solo aggiungendo ?fx=1 all'URL. */
const FX_DOCK_ENABLED = new URLSearchParams(window.location.search).get('fx') === '1'

export function WordModeBar(props) {
  return FX_DOCK_ENABLED ? <WordModeDock {...props} /> : null
}

function WordModeDock({ mode, cycling = false, onSelect, onOpen, onPause }) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const [scrolledOff, setScrolledOff] = useState(
    () => window.scrollY > window.innerHeight * 0.16,
  )
  const panelId = 'hero-word-modes'
  const activeMode = WORD_MODES.find((item) => item.id === mode) || WORD_MODES[0]

  /* La dock vive solo nella Hero: oltre il ~16% di scroll svanisce e il tray si chiude. */
  useEffect(() => {
    let wasOff = window.scrollY > window.innerHeight * 0.16
    const update = () => {
      const off = window.scrollY > window.innerHeight * 0.16
      if (off === wasOff) return
      wasOff = off
      setScrolledOff(off)
      if (off) {
        setOpen(false)
        if (onPause) onPause()
      }
    }
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [onPause])

  const select = useCallback(
    (event) => {
      const next = event.currentTarget.getAttribute('data-mode')
      if (!next) return
      playNavTick()
      onSelect(next)
    },
    [onSelect],
  )

  const toggle = () => {
    const next = !open
    playNavTick()
    if (next) {
      if (onOpen) onOpen()
    } else if (onPause) {
      onPause()
    }
    setOpen(next)
  }

  const togglePlay = () => {
    playNavTick()
    if (cycling) {
      if (onPause) onPause()
    } else if (onOpen) {
      onOpen()
    }
  }

  return (
    <div className={`word-modes${open ? ' is-open' : ''}${scrolledOff ? ' is-off' : ''}`}>
      <div className="word-modes__panel" id={panelId} hidden={!open}>
        <div className="word-modes__track" role="group" aria-label={t.hero.wordGroup}>
          {WORD_MODES.map((item) => {
            const active = item.id === mode
            return (
              <button
                key={item.id}
                type="button"
                className={`word-modes__pill${active ? ' is-active' : ''}`}
                aria-pressed={active}
                data-mode={item.id}
                onClick={select}
              >
                {item.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="word-modes__dock">
        <button
          type="button"
          className="word-modes__toggle"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={toggle}
        >
          <span className="word-modes__fx" aria-hidden="true">FX</span>
          <span className="word-modes__dot" aria-hidden="true">·</span>
          <span className="word-modes__current">{activeMode.label}</span>
          <ChevronDown className="word-modes__chevron" />
        </button>
        <span className="word-modes__divider" aria-hidden="true" />
        <button
          type="button"
          className={`word-modes__play${cycling ? ' is-playing' : ''}`}
          aria-label={cycling ? t.hero.fxPause : t.hero.fxResume}
          aria-pressed={cycling}
          onClick={togglePlay}
        >
          {cycling ? <Pause /> : <Play />}
        </button>
      </div>
    </div>
  )
}
