export const INTRO_STORAGE_KEY = 'earthos_intro_seen'
export const INTRO_RETEST_PARAM = 'intro'

export function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

export function wasIntroSeen() {
  try {
    return window.sessionStorage.getItem(INTRO_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function markIntroSeen() {
  try {
    window.sessionStorage.setItem(INTRO_STORAGE_KEY, '1')
  } catch {
    /* storage non disponibile: nessun problema */
  }
}

/* L'intro parte a ogni caricamento/refresh della pagina: nessuno skip automatico
   tramite sessionStorage. Restano solo il bypass prefers-reduced-motion, il pulsante
   "Salta intro" e Esc. */
export function shouldPlayIntro() {
  if (typeof window === 'undefined') return false
  if (prefersReducedMotion()) {
    markIntroSeen()
    return false
  }
  return true
}
