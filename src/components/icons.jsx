/* Marchio EarthOS: eclissi minimale (arco bianco + falce azzurro ghiaccio) con una sola orbita obliqua. */
export const Logo = (props) => (
  <svg viewBox="0 0 28 28" fill="none" aria-hidden="true" {...props}>
    <ellipse
      cx="14"
      cy="14"
      rx="12.2"
      ry="4.4"
      transform="rotate(-24 14 14)"
      stroke="#7cc4fa"
      strokeWidth="1"
    />
    <circle cx="14" cy="14" r="6.3" fill="#02040a" stroke="#ffffff" strokeWidth="1.2" />
    <path d="M14 7.7a6.3 6.3 0 0 1 0 12.6 5.1 5.1 0 0 0 0-12.6Z" fill="#7cc4fa" />
  </svg>
)

export const ArrowDown = (props) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="M10 4v12M5 11l5 5 5-5" />
  </svg>
)

export const ArrowUp = (props) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="M10 16V4M5 9l5-5 5 5" />
  </svg>
)

export const Play = (props) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...props}>
    <path d="M6.5 4.2v11.6L16 10 6.5 4.2Z" />
  </svg>
)

export const Pause = (props) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...props}>
    <rect x="5.4" y="4.2" width="3.2" height="11.6" rx="0.8" />
    <rect x="11.4" y="4.2" width="3.2" height="11.6" rx="0.8" />
  </svg>
)

export const ChevronDown = (props) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="m5 7.5 5 5 5-5" />
  </svg>
)

export const Menu = (props) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true" {...props}>
    <path d="M4 8h16M4 16h16" />
  </svg>
)

export const Check = (props) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="m4.5 10.5 3.6 3.6L15.5 6.5" />
  </svg>
)

export const CrossMark = (props) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true" {...props}>
    <path d="m5.5 5.5 9 9M14.5 5.5l-9 9" />
  </svg>
)

export const Close = (props) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true" {...props}>
    <path d="m6 6 12 12M18 6 6 18" />
  </svg>
)
