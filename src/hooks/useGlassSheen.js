import { useCallback, useEffect, useRef } from 'react'

/* Micro-sheen e bordo speculare "Apple Liquid Glass": aggiorna --mx/--my (percentuali)
   con throttling rAF (zero re-render React, max 1 update per frame) usando coordinate relative al nodo. */
export default function useGlassSheen() {
  const rafRef = useRef(0)
  const pendingRef = useRef(null)

  useEffect(
    () => () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    },
    [],
  )

  const onGlassMove = useCallback((event) => {
    if (event.pointerType === 'touch') return
    const node = event.currentTarget
    if (!node) return
    pendingRef.current = { node, x: event.clientX, y: event.clientY }
    if (rafRef.current) return
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0
      const item = pendingRef.current
      pendingRef.current = null
      if (!item || !item.node.isConnected) return
      const rect = item.node.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      const mx = Math.max(0, Math.min(100, ((item.x - rect.left) / rect.width) * 100))
      const my = Math.max(0, Math.min(100, ((item.y - rect.top) / rect.height) * 100))
      item.node.style.setProperty('--mx', `${mx.toFixed(1)}%`)
      item.node.style.setProperty('--my', `${my.toFixed(1)}%`)
    })
  }, [])

  return { onGlassMove }
}
