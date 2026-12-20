import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LanguageContext } from './languageContext.js'
import { DEFAULT_LANG, LANGUAGES, LANG_STORAGE_KEY, translations } from './translations.js'

function readInitialLang() {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY)
    if (saved && LANGUAGES.includes(saved)) return saved
  } catch {
    /* storage non disponibile: resta la lingua predefinita */
  }
  return DEFAULT_LANG
}

function applyDocumentLang(lang) {
  const meta = translations[lang].meta
  document.documentElement.lang = lang
  document.title = meta.title
  const description = document.querySelector('meta[name="description"]')
  if (description) description.setAttribute('content', meta.description)
}

/* Lingua globale IT | EN: preferenza in localStorage, <html lang>, <title> e meta description
   aggiornati; al cambio applica una micro-transizione fade + blur + rise (~300 ms).
   L'intro parte a ogni caricamento della pagina (bypass solo con reduced-motion, Esc o Salta). */
export default function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(readInitialLang)
  const previousLang = useRef(lang)
  const swapTimer = useRef(0)

  useEffect(() => {
    applyDocumentLang(lang)
  }, [lang])

  useEffect(() => {
    if (previousLang.current === lang) return undefined
    previousLang.current = lang
    const root = document.documentElement
    root.classList.remove('lang-swap')
    /* Riavvio forzato dell'animazione CSS dopo il cambio testi. */
    void root.offsetWidth
    root.classList.add('lang-swap')
    window.clearTimeout(swapTimer.current)
    swapTimer.current = window.setTimeout(() => root.classList.remove('lang-swap'), 340)
    return () => window.clearTimeout(swapTimer.current)
  }, [lang])

  const setLang = useCallback((next) => {
    if (!LANGUAGES.includes(next)) return
    setLangState(next)
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next)
    } catch {
      /* storage non disponibile: la lingua resta attiva per la sessione */
    }
  }, [])

  const value = useMemo(
    () => ({
      lang,
      t: translations[lang],
      setLang,
      toggleLang: () => setLang(lang === 'it' ? 'en' : 'it'),
    }),
    [lang, setLang],
  )

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}
