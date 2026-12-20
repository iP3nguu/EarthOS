import { useCallback, useEffect, useState } from 'react'
import { HERO_WORDS, WORD_MODES } from '../i18n/translations.js'
import { usePrefersReducedMotion } from './usePrefersReducedMotion.js'

export const WORD_CYCLE_MS = 2600
export const DEFAULT_WORD_MODE = 'scramble'

function indexForLang(lang) {
  const found = HERO_WORDS.findIndex((item) => item.lang === lang)
  return found >= 0 ? found : 0
}

/* Parola "Terra" della Hero.
   - Di default la frase resta pulita e coerente con la lingua del sito: IT → Terra, EN → Earth.
   - Il ciclo tra le 10 lingue parte solo quando l'utente apre/usa la dock FX o preme Play.
   - Chiudere la dock o premere Pausa ferma il ciclo senza resettare la parola corrente.
   - Cambiare modalità FX fa ripartire subito l'animazione sulla parola corrente (bump di cycle),
     senza mai riportarla a "Terra".
   - reduced-motion: nessun ciclo automatico, nessuna animazione. */
export function useWordCycle(enabled = true, lang = 'it') {
  const reduced = usePrefersReducedMotion()
  const [index, setIndex] = useState(() => indexForLang(lang))
  const [mode, setMode] = useState(DEFAULT_WORD_MODE)
  const [cycle, setCycle] = useState(0)
  const [cycling, setCycling] = useState(false)
  const [syncedLang, setSyncedLang] = useState(lang)

  /* Cambio lingua senza rimontare la Hero: modalità FX e stato del ciclo restano intatti.
     Se il ciclo è fermo, la parola si riallinea alla lingua del sito (Terra / Earth). */
  if (syncedLang !== lang) {
    setSyncedLang(lang)
    if (!cycling) setIndex(indexForLang(lang))
  }

  useEffect(() => {
    if (reduced || !enabled || !cycling) return undefined
    const id = window.setInterval(() => {
      setIndex((current) => (current + 1) % HERO_WORDS.length)
    }, WORD_CYCLE_MS)
    return () => window.clearInterval(id)
  }, [reduced, enabled, cycling])

  /* Avvio ciclo (dock FX o Play): parte dalla parola corrente, senza reset. */
  const startCycle = useCallback(() => {
    setCycle((current) => current + 1)
    setCycling(true)
  }, [])

  /* Pausa o chiusura dock: ferma il ciclo, la parola corrente resta dov'è. */
  const stopCycle = useCallback(() => {
    setCycling(false)
  }, [])

  const selectMode = useCallback(
    (next) => {
      if (!WORD_MODES.some((item) => item.id === next)) return
      setMode(next)
      /* Bump della chiave: l'animazione riparte subito sulla parola corrente. */
      setCycle((current) => current + 1)
    },
    [],
  )

  return { index, mode, cycle, reduced, cycling, selectMode, startCycle, stopCycle }
}
