import { useState } from 'react'
import { useLanguage } from '../i18n/useLanguage.js'
import { formatNumber } from '../i18n/translations.js'
import { playSliderTick } from '../lib/soundEngine.js'

/* Micro-calcolatore interattivo nella card 2.700 L (#fashion):
   slider T-shirt / anno (1–30, default 5) → litri totali + equivalente in docce e giorni di acqua potabile. */
const LITERS_PER_TSHIRT = 2700
const LITERS_PER_SHOWER = 65
const LITERS_PER_DAY = 2

export default function FashionCalculator() {
  const { t, lang } = useLanguage()
  const calc = t.chapters.fashion.card.calculator
  const [tshirts, setTshirts] = useState(5)
  const total = tshirts * LITERS_PER_TSHIRT
  const showers = Math.round(total / LITERS_PER_SHOWER)
  const days = Math.round(total / LITERS_PER_DAY)

  return (
    <div className="calc">
      <div className="calc__head">
        <label className="calc__label" htmlFor="fashion-tshirts">
          {calc.label}
        </label>
        <output className="calc__count" htmlFor="fashion-tshirts">
          {formatNumber(tshirts, 0, false, lang)}
        </output>
      </div>
      <input
        id="fashion-tshirts"
        className="calc__range"
        type="range"
        min="1"
        max="30"
        step="1"
        value={tshirts}
        aria-label={calc.aria}
        aria-valuetext={`${tshirts} ${calc.label}`}
        onChange={(event) => {
          const next = Number(event.target.value)
          setTshirts(next)
          playSliderTick((next - 1) / 29)
        }}
      />
      <div className="calc__result" aria-live="polite">
        <p className="calc__total">
          {formatNumber(total, 0, true, lang)} <span>{calc.perYear}</span>
        </p>
        <p className="calc__equiv">
          {calc.approx} {formatNumber(showers, 0, true, lang)} {calc.showers} ·{' '}
          {formatNumber(days, 0, true, lang)} {calc.days}
        </p>
      </div>
    </div>
  )
}
