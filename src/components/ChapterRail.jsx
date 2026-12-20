import { useLanguage } from '../i18n/useLanguage.js'
import { playNavTick } from '../lib/soundEngine.js'
import './ChapterRail.css'

/* Rail verticale minimalista sul bordo destro desktop: 4 hairline tick cliccabili 01–04.
   Stato attivo legato allo scroll-spy, label compatta in hover/focus, navigazione Lenis. */
export default function ChapterRail({ active = null, introHidden = false }) {
  const { t } = useLanguage()
  const a11y = t.a11y
  /* Nascosta sulla Hero (#top): compare dolcemente solo dentro i capitoli 01–04. */
  const hidden = !active || active === 'top'
  return (
    <nav
      className={`chapter-rail${hidden ? ' is-hidden' : ''}${introHidden ? ' is-intro-hidden' : ''}`}
      aria-label={a11y.chapterNav || 'Capitoli'}
    >
      <ol>
        {t.nav.links.map((link, index) => {
          const number = String(index + 1).padStart(2, '0')
          const isActive = active === link.id
          return (
            <li key={link.id}>
              <a
                href={link.href}
                className={`chapter-rail__item${isActive ? ' is-active' : ''}`}
                aria-current={isActive ? 'location' : undefined}
                onClick={() => playNavTick(link.id)}
              >
                <span className="chapter-rail__label">{link.label}</span>
                <span className="chapter-rail__num">{number}</span>
                <span className="chapter-rail__tick" aria-hidden="true" />
              </a>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
