import { useEffect, useState } from 'react'
import { useLanguage } from '../i18n/useLanguage.js'
import { enterIntroAudio, isSoundEnabled, subscribeSound } from '../lib/soundEngine.js'
import './IntroLoader.css'

/* Pillola audio "Audio off · attiva" / "Sound off · enable" in basso a sinistra
   durante la Hero: sparisce quando l'audio si attiva o quando si lascia la Hero. */
export default function AudioNudge({ visible = true }) {
  const { t } = useLanguage()
  const [audioOn, setAudioOn] = useState(() => isSoundEnabled())
  const [pastHero, setPastHero] = useState(() => window.scrollY > window.innerHeight * 0.85)

  useEffect(() => subscribeSound(setAudioOn), [])

  useEffect(() => {
    let last = window.scrollY > window.innerHeight * 0.85
    let rafId = 0
    const update = () => {
      rafId = 0
      const next = window.scrollY > window.innerHeight * 0.85
      if (next === last) return
      last = next
      setPastHero(next)
    }
    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(update)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', update)
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [])

  const hidden = !visible || audioOn || pastHero

  return (
    <button
      className={`audio-nudge${hidden ? ' is-on' : ''}`}
      type="button"
      disabled={audioOn}
      aria-hidden={hidden}
      tabIndex={hidden ? -1 : 0}
      onClick={() => enterIntroAudio()}
    >
      <span className="intro-loader__audio-dot" aria-hidden="true" />
      {t.intro.audioOff}
    </button>
  )
}
