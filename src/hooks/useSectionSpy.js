import { useCallback, useEffect, useRef, useState } from 'react'

export const CHAPTER_IDS = ['tech', 'fashion', 'oceani', 'azione']
export const NAVIGATE_EVENT = 'earthos:navigate'
/* Linea deterministica: centro del viewport. */
const SPY_RATIO = 0.5
/* Rete di sicurezza se Lenis non chiama onComplete (es. navigazione interrotta). */
const LOCK_MS = 6000
/* Tolleranza in px per considerare lo scroll davvero arrivato al target. */
const ARRIVE_TOLERANCE = 12

/* Isteresi verticale (px) al confine Hero ↔ #tech per evitare rimbalzi/flicker allo scroll. */
const TOP_HYSTERESIS_PX = 48

/* Sezione che attraversa il centro viewport; l'ultima (#azione) resta attiva fino al footer. */
function readRawSection(prevActive) {
  const line = window.innerHeight * SPY_RATIO
  let found = null
  for (let i = 0; i < CHAPTER_IDS.length; i += 1) {
    const id = CHAPTER_IDS[i]
    const el = document.getElementById(id)
    if (!el) continue
    const rect = el.getBoundingClientRect()
    const isLast = i === CHAPTER_IDS.length - 1
    const hysteresis = i === 0 && prevActive === id ? TOP_HYSTERESIS_PX : 0
    if (rect.top <= line + hysteresis && (rect.bottom > line || isLast)) found = id
  }
  return found
}

function viewFor(id) {
  if (CHAPTER_IDS.includes(id)) return { active: id, hud: id }
  return { active: null, hud: 'top' }
}

function targetScrollY(el, id) {
  if (id === 'top') return 0
  const maxScroll = Math.max(document.documentElement.scrollHeight - window.innerHeight, 0)
  const marginTop = Number.parseFloat(window.getComputedStyle(el).scrollMarginTop) || 0
  const y = window.scrollY + el.getBoundingClientRect().top - marginTop
  return Math.min(Math.max(y, 0), maxScroll)
}

/* Sincronizza URL con debouncing (solo dopo assestamento scroll) senza voci spurie o salti. */
function writeCleanHash(id) {
  const want = !id || id === 'top' ? window.location.pathname + window.location.search : `#${id}`
  const current = !id || id === 'top' ? window.location.pathname + window.location.search : window.location.hash
  if (
    (!id || id === 'top' ? window.location.hash !== '' : current !== want)
  ) {
    try {
      window.history.replaceState(null, '', want)
    } catch {
      /* history non disponibile: nessun problema */
    }
  }
}

/* Scroll-spy deterministico rispetto al centro del viewport.
   Lock temporaneo solo su click diretto alle ancore Lenis: resta sul target finché Lenis
   non è davvero arrivato (onComplete + posizione entro la tolleranza) e cade subito se
   l'utente scorre a mano. L'hash URL segue sempre la sezione attiva con replaceState. */
export function useSectionSpy() {
  const [active, setActive] = useState(null)
  const [hudKey, setHudKey] = useState('top')
  const lockRef = useRef(null)
  const rafRef = useRef(0)
  const hashTimerRef = useRef(0)
  /* Cache dell'ultimo stato pubblicato: evita setState inutili a ogni frame di scroll. */
  const viewRef = useRef({ active: undefined, hud: undefined })

  const syncHash = useCallback((id) => {
    window.clearTimeout(hashTimerRef.current)
    hashTimerRef.current = window.setTimeout(() => {
      writeCleanHash(id)
    }, 160)
  }, [])

  const applyView = useCallback((nextActive, nextHud) => {
    if (viewRef.current.active !== nextActive) {
      viewRef.current.active = nextActive
      setActive(nextActive)
    }
    if (viewRef.current.hud !== nextHud) {
      viewRef.current.hud = nextHud
      setHudKey(nextHud)
    }
  }, [])

  const applyLock = useCallback((id) => {
    const view = viewFor(id)
    applyView(view.active, view.hud)
    syncHash(view.active || 'top')
  }, [applyView, syncHash])

  const clearLock = useCallback(() => {
    const prev = lockRef.current
    if (prev && prev.timer) window.clearTimeout(prev.timer)
    lockRef.current = null
  }, [])

  const compute = useCallback(() => {
    rafRef.current = 0
    const lock = lockRef.current
    if (lock) {
      if (lock.endSignaled) {
        const el = document.getElementById(lock.id)
        const expected = el ? targetScrollY(el, lock.id) : lock.targetY
        const near = expected == null || Math.abs(window.scrollY - expected) <= ARRIVE_TOLERANCE
        if (near) clearLock()
      }
      if (lockRef.current) {
        applyLock(lock.id)
        return
      }
    }
    const raw = readRawSection(viewRef.current.active)
    const id = raw ?? 'top'
    applyView(raw, id)
    syncHash(id)
  }, [applyLock, applyView, clearLock, syncHash])

  const schedule = useCallback(() => {
    if (!rafRef.current) rafRef.current = requestAnimationFrame(compute)
  }, [compute])

  const lockTo = useCallback(
    (rawId) => {
      const id = String(rawId || '').replace(/^#/, '')
      if (!id) return
      clearLock()
      const el = document.getElementById(id)
      const targetY = el || id === 'top' ? targetScrollY(el, id) : null
      /* Lock saldo: durante il tragitto Lenis lo scroll-spy resta inchiodato al
         target (mai flash di un capitolo intermedio, es. 03 Oceans da #tech a #fashion). */
      const timer = window.setTimeout(() => {
        if (lockRef.current && lockRef.current.timer === timer) {
          lockRef.current = null
          schedule()
        }
      }, LOCK_MS)
      lockRef.current = { id, timer, targetY, endSignaled: false }
      applyLock(id)
    },
    [applyLock, clearLock, schedule],
  )

  const markArrived = useCallback(
    (id) => {
      const lock = lockRef.current
      if (lock && lock.id === id) {
        lock.endSignaled = true
        schedule()
      } else {
        schedule()
      }
    },
    [schedule],
  )

  const releaseLock = useCallback(() => {
    if (!lockRef.current) return
    clearLock()
    schedule()
  }, [clearLock, schedule])

  useEffect(() => {
    const onNavigate = (event) => {
      const detail = (event && event.detail) || {}
      const hash = detail.hash ? String(detail.hash) : ''
      const id = hash.replace(/^#/, '')
      if (detail.phase === 'end') {
        markArrived(id)
        return
      }
      if (id) lockTo(id)
    }
    const onScroll = () => schedule()
    window.addEventListener(NAVIGATE_EVENT, onNavigate)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', schedule)
    window.addEventListener('wheel', releaseLock, { passive: true })
    window.addEventListener('touchstart', releaseLock, { passive: true })
    window.addEventListener('keydown', releaseLock)
    compute()
    return () => {
      window.removeEventListener(NAVIGATE_EVENT, onNavigate)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', schedule)
      window.removeEventListener('wheel', releaseLock)
      window.removeEventListener('touchstart', releaseLock)
      window.removeEventListener('keydown', releaseLock)
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      window.clearTimeout(hashTimerRef.current)
      clearLock()
    }
  }, [compute, lockTo, markArrived, releaseLock, schedule, clearLock])

  return { active, hudKey, lockTo }
}
