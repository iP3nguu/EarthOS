import { useCallback, useRef } from 'react'
import { usePrefersReducedMotion } from './usePrefersReducedMotion.js'

/* Micro-magnetismo desktop per CTA (±strength px): spento su touch e con prefers-reduced-motion. */
export function useMagnetic(strength = 4) {
  const reduced = usePrefersReducedMotion()
  const ref = useRef(null)

  const onPointerMove = useCallback(
    (event) => {
      if (reduced || event.pointerType === 'touch') return
      const node = ref.current
      if (!node) return
      const rect = node.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      const x = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2))
      const y = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height - 0.5) * 2))
      node.style.setProperty('--mag-x', `${(x * strength).toFixed(2)}px`)
      node.style.setProperty('--mag-y', `${(y * strength).toFixed(2)}px`)
    },
    [reduced, strength],
  )

  const onPointerLeave = useCallback(() => {
    const node = ref.current
    if (!node) return
    node.style.setProperty('--mag-x', '0px')
    node.style.setProperty('--mag-y', '0px')
  }, [])

  return { targetRef: ref, onPointerMove, onPointerLeave }
}
