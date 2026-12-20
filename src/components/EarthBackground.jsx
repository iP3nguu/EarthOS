import { playStarfall } from '../lib/soundEngine.js'
import { useEffect, useRef } from 'react'
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  FrontSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NoColorSpace,
  NormalBlending,
  OrthographicCamera,
  PlaneGeometry,
  Points,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import './EarthBackground.css'

const HALO_RATIO = 1.24
const MAX_FRAME_DELTA = 0.05
const MOVE_KEYS = ['cx', 'cy', 'r', 'halo', 'haloPower', 'rim']
const SECTION_IDS = ['top', 'tech', 'fashion', 'oceani', 'azione']

/* Costanti di smorzamento (1/secondo): più basse = movimento più morbido. */
const MOVE_RATE = 3.2
const MOUSE_RATE = 2.6
const REDUCED_RATE = 22

/* Regia della luce per capitolo (stessa direzione base: giorno a sinistra, notte a destra):
   Hero = alba orbitale, #tech = più lato notturno ambra, #fashion = luce più morbida
   dietro 2.700 L, #oceani = nuvole più contenute per stacco netto del titolo, #azione = orizzonte calmo. */
const LIGHT_STATES = [
  { dir: new Vector3(-0.8, 0.22, 0.46).normalize(), day: 0.9, night: 1.75, halo: 0.92, rim: 0.72 },
  { dir: new Vector3(-0.2, 0.3, 0.72).normalize(), day: 0.9, night: 2.3, halo: 0.86, rim: 0.66 },
  { dir: new Vector3(0.55, 0.36, 0.7).normalize(), day: 0.9, night: 1.6, halo: 0.78, rim: 0.56 },
  { dir: new Vector3(-0.56, 0.14, 0.6).normalize(), day: 0.72, night: 1.45, halo: 0.9, rim: 0.68 },
  { dir: new Vector3(-0.72, 0.07, 0.62).normalize(), day: 0.66, night: 1.3, halo: 0.8, rim: 0.6 },
]
const LIGHT_COUNT = LIGHT_STATES.length - 1

/* Cinema Gate "First Light": Terra in eclissi. Il sole è fisicamente sotto
   l'orizzonte sinistro-basso (SUN_GATE_DIR): faccia frontale e nuvole quasi spente,
   luci ambra notturne e solo un sottilissimo bordo azzurro d'atmosfera (Next Earth). */
const SUN_GATE_DIR = new Vector3(-0.86, -0.4, 0.36).normalize()
const GATE_LIGHT = {
  day: 0.06,
  night: 2.35,
  halo: 0.22,
  rim: 0.62,
}
/* Intro in tre battute (4.2s dal click):
   0.0 → 0.9s uscita pulita e push-in pesante sulla Terra;
   0.9 → 2.8s alba orbitale (il Sole passa dietro il pianeta e accende il limbo);
   2.6 → 4.2s la luce si attenua, la camera si allontana fino alla posa Hero. */
const FILM_MS = 4200
const GATE_EXPOSURE = 0.62
/* Il Sole dell'alba: dietro il pianeta, alto a sinistra, lontano dal nucleo della galassia. */
const SUN_DAWN_DIR = new Vector3(-0.52, 0.58, -0.63).normalize()
/* Curva unica continua smootherstep t³(t(6t−15)+10): zero stacchi. */
function smoother(t) {
  const x = Math.min(1, Math.max(0, t))
  return x * x * x * (x * (x * 6 - 15) + 10)
}
const EARTH_SPIN = 0.032
/* Le nuvole ruotano un po' più veloci della superficie (circa 1.35×): venti in movimento. */
const CLOUD_SPIN = EARTH_SPIN * 1.35

/* Via Lattea fotografica su Sfera BackSide r=60. La texture public/textures/milkyway.webp
   nasce da scripts/prep-milkyway.py (eso0932a, ESO/S. Brunier, CC BY 4.0): stelle tolte
   senza sfocare le polveri e palette già applicata. Le stelle nitide le disegnano lo
   shader (due strati fitti) e i Points in primo piano. */
const SKY_RADIUS = 60
/* La sfera vive dietro stelle e Terra (ortho: la distanza non cambia la scala). */
const SKY_Z = -20
/* Inclinazione della fascia: ~30° dal basso-sinistra verso l'alto-destra. */
const SKY_ANGLE = 0.52
/* Livelli: Gate 0.85, Hero 0.88 (con uCenterDim dietro No Reset), scroll 0.22
   (#tech–#azione): presente ma mai sporca dietro le card. */
const SKY_GATE_LEVEL = 0.85
const SKY_HERO_LEVEL = 0.88
const SKY_SCROLL_LEVEL = 0.22
/* Respiro nebulosa lentissimo: ±2% a 0.05 Hz (~20s). */
const SKY_BREATH_AMP = 0.02
const SKY_BREATH_HZ = 0.05
/* Starfield naturale e ben leggibile: zero halo gigante o punti elettrici. */
const SKY_STAR_GATE = 0.92
const SKY_STAR_PAGE = 1
/* Rotazione della volta attorno al polo galattico (0.006 rad/s): scorre lungo la
   banda (uSpin), l'angolo della fascia sullo schermo resta fisso a SKY_ANGLE. */
const SKY_SPIN = 0.012
/* Deriva limitata: oscillazione lenta ±0.06 rad (periodo ~63s, velocità di picco
   0.006 rad/s) così il centro galattico non esce mai dall'inquadratura. */
const SKY_SPIN_AMP = 0.1
/* Livello del cielo legato allo scroll: risale in fretta tornando in cima
   ("Torna all'inizio" → Hero subito piena), scende più morbido verso i capitoli. */
const SKY_LEVEL_RATE_UP = 7
const SKY_LEVEL_RATE_DOWN = 3
const SKY_RATE = 0.9
/* Parallasse mouse smorzata: Via Lattea 0.10× della Terra (base Terra ridotta a 0.036). */
const SKY_PARALLAX_X = 0.0036
const SKY_PARALLAX_Y = 0.0027
const SKY_MOUSE_ROT = 0.0025
const SKY_SCROLL_SHIFT = 0.008
const SKY_SCROLL_ROT = 0.01
const SKY_TILT_X = 0.002
const SKY_TILT_Y = 0.0025
const EARTH_MOUSE_PARALLAX_X = 0.036
const EARTH_MOUSE_PARALLAX_Y = 0.027
/* Piani di parallasse stelle: medie 0.45×, fini 0.25× (Terra 1.0×). */
const STAR_LAYER_FINE = 0.25
const STAR_LAYER_MEDIUM = 0.45
/* Starfield brillante: ~800 micro-stelle (0.8–1.3px) + ~110 medie (1.4–2.1px)
   + ~16 stelle hero (2.6–4.0px, glow soft + raggi a croce), tinte
   #FFFFFF / #BFDFFF / #FFE7C2 / #DEC8FF. */
const STAR_FINE_COUNT = 800
const STAR_MEDIUM_COUNT = 260
const STAR_GUIDE_COUNT = 24
const STAR_COUNT = STAR_FINE_COUNT + STAR_MEDIUM_COUNT + STAR_GUIDE_COUNT
const MEDIUM_START = STAR_FINE_COUNT
const GUIDE_START = STAR_FINE_COUNT + STAR_MEDIUM_COUNT
/* Quota contenuta lungo la diagonale galattica; il resto copre tutto il quadro. */
const BAND_FINE_COUNT = 260
const BAND_MEDIUM_COUNT = 48
/* Twinkle visibile sul 55% delle stelle: ±32%, 0.6–1.8 Hz. */
const STAR_TWINKLE_AMP = 0.32
const STAR_TWINKLE_SHARE = 0.55
const STAR_TWINKLE_MIN_HZ = 0.6
const STAR_TWINKLE_MAX_HZ = 1.8
const STAR_LAYER_GUIDE = 0.35
/* Stelle cadenti: pool di 2, prima scia dopo ~0.8s, poi una ogni 1.6–3.4s, durata
   0.95–1.35s (Gate e pagina, mai nel film). Un clic sul cielo ne lancia una. */
const SHOOT_POOL = 2
const SHOOT_MIN_S = 15
const SHOOT_MAX_S = 20
const SHOOT_DUR_MIN_S = 0.95
const SHOOT_DUR_MAX_S = 1.35
/* Pulviscolo cosmico 3D: ~120 particelle morbide in un volume reale (z -18 → -2.5). */
const SKY_DUST_COUNT = 120

/* Colori della palette Via Lattea in sRGB grezzo (grading fuori dal tone mapping). */
const srgbVec = (r, g, b) => new Vector3(r / 255, g / 255, b / 255)

const DUST_PALETTE = [
  { color: new Color('#ffffff'), limit: 0.4 },
  { color: new Color('#dceeff'), limit: 0.64 },
  { color: new Color('#bae6fd'), limit: 0.82 },
  { color: new Color('#7dd3fc'), limit: 0.93 },
  { color: new Color('#a7f3d0'), limit: 1 },
]

/* Posizione della Terra per ogni sezione:
   cx/cy = centro in frazioni del viewport, r = raggio in metà-altezze. */
function getStates(width) {
  if (width < 760) {
    return [
      { cx: 0.5, cy: 1.09, r: 0.9, halo: 0.95, haloPower: 2.7, rim: 0.7 },
      { cx: 0.8, cy: 0.28, r: 0.48, halo: 0.9, haloPower: 2.7, rim: 0.66 },
      { cx: 0.0, cy: 0.26, r: 0.42, halo: 0.9, haloPower: 2.7, rim: 0.66 },
      { cx: 1.0, cy: 0.2, r: 0.42, halo: 0.9, haloPower: 2.7, rim: 0.66 },
      { cx: 0.0, cy: 0.2, r: 0.42, halo: 0.55, haloPower: 2.5, rim: 0.45 },
    ]
  }
  if (width < 1080) {
    return [
      { cx: 0.5, cy: 1.12, r: 1.05, halo: 0.95, haloPower: 2.7, rim: 0.7 },
      { cx: 1.02, cy: 0.4, r: 0.54, halo: 0.9, haloPower: 2.7, rim: 0.66 },
      { cx: -0.1, cy: 0.42, r: 0.5, halo: 0.9, haloPower: 2.7, rim: 0.66 },
      { cx: 1.05, cy: 0.45, r: 0.54, halo: 0.9, haloPower: 2.7, rim: 0.66 },
      { cx: -0.06, cy: 0.45, r: 0.54, halo: 0.55, haloPower: 2.5, rim: 0.45 },
    ]
  }
  return [
    { cx: 0.5, cy: 1.14, r: 1.2, halo: 0.95, haloPower: 2.7, rim: 0.7 },
    { cx: 1.08, cy: 0.4, r: 0.62, halo: 0.9, haloPower: 2.7, rim: 0.66 },
    { cx: -0.1, cy: 0.42, r: 0.56, halo: 0.9, haloPower: 2.7, rim: 0.66 },
    { cx: 1.09, cy: 0.5, r: 0.64, halo: 0.9, haloPower: 2.7, rim: 0.66 },
    { cx: -0.07, cy: 0.48, r: 0.58, halo: 0.45, haloPower: 2.5, rim: 0.36 },
  ]
}

/* Temperature colore naturali per micro-stelle, medie, guide e pulviscolo:
   #FFFFFF, #E2EBFA, #F2E7D8 (zero ciano neon). */
const STAR_TINTS = [
  { color: new Color('#ffffff'), limit: 0.34 },
  { color: new Color('#bfdfff'), limit: 0.6 },
  { color: new Color('#ffe7c2'), limit: 0.82 },
  { color: new Color('#dec8ff'), limit: 1 },
]

/* Piano di colore del pulviscolo cosmico: azzurro, ambra tenue, lilla. */
const DUST_TINTS = [
  { color: new Color('#9ec5ff'), limit: 0.4 },
  { color: new Color('#f5d0a9'), limit: 0.72 },
  { color: new Color('#c8b6ff'), limit: 1 },
]

/* Starfield 3D deterministico (THREE.Points): stelle puntiformi cristalline distribuite
   sullo spazio con distanza minima (niente grappoli), divise in micro, medie e guide.
   Posizioni in coordinate schermo normalizzate (poi ruotate da SKY_ANGLE): lo shader
   le rimappa sull'aspetto corrente. */
function createStarfield() {
  let value = 0x51f15e
  const random = () => {
    value = (value * 1664525 + 1013904223) >>> 0
    return value / 4294967296
  }
  /* Approssimazione gaussiana (somma di 4 uniformi): σ ≈ 0.29. */
  const gauss = () => (random() + random() + random() + random() - 2) * 0.5

  const positions = new Float32Array(STAR_COUNT * 3)
  const colors = new Float32Array(STAR_COUNT * 3)
  const sizes = new Float32Array(STAR_COUNT)
  const alphas = new Float32Array(STAR_COUNT)
  const glows = new Float32Array(STAR_COUNT)
  const layers = new Float32Array(STAR_COUNT)
  const twinklePhase = new Float32Array(STAR_COUNT)
  const twinkleRate = new Float32Array(STAR_COUNT)
  const twinkleAmp = new Float32Array(STAR_COUNT)

  /* Rettangolo ampio in coordinate locali (poi ruotato di SKY_ANGLE): copre anche gli
     angoli su 16:9 e 21:9. */
  const extentX = 2.56
  const extentY = 2.3

  for (let index = 0; index < STAR_COUNT; index += 1) {
    const isGuide = index >= GUIDE_START
    const isMedium = !isGuide && index >= MEDIUM_START
    let qx = 0
    let qy = 0
    const bandLimit = isMedium ? BAND_MEDIUM_COUNT : BAND_FINE_COUNT
    const bandStart = isMedium ? MEDIUM_START : 0
    const inBand = !isGuide && index - bandStart < bandLimit

    if (isGuide) {
      /* Stelle hero in coordinate schermo (il gruppo non ruota): sempre tutte visibili. */
      for (let attempt = 0; attempt < 60; attempt += 1) {
        qx = (random() * 2 - 1) * 0.95
        qy = random() * 1.84 - 0.9
        if (Math.abs(qx) < 0.38 && qy > -0.22 && qy < 0.8) continue
        if (Math.abs(qx) < 0.46 && qy < -0.2) continue
        let free = true
        for (let other = GUIDE_START; other < index; other += 1) {
          if (Math.hypot((positions[other * 3] - qx) * 1.8, positions[other * 3 + 1] - qy) < 0.26) free = false
        }
        if (free) break
      }
    } else if (inBand) {
      /* Quota più fitta lungo la diagonale galattica (asse locale x). */
      const along = (random() + random() - 1) * 1.55
      const spread = random() < 0.28 ? 0.55 : 0.28
      qx = along
      qy = gauss() * spread + 0.02
    } else {
      /* Distribuzione ben distanziata: distanza minima tra le stelle. */
      const minGap = isMedium ? 0.12 : 0.06
      for (let attempt = 0; attempt < 28; attempt += 1) {
        const cx = (random() * 2 - 1) * extentX
        const cy = (random() * 2 - 1) * extentY
        let free = true
        for (let other = 0; other < index; other += 1) {
          const dx = positions[other * 3] - cx
          const dy = positions[other * 3 + 1] - cy
          const gap = minGap
          if (dx * dx + dy * dy < gap * gap) {
            free = false
            break
          }
        }
        if (free || attempt === 27) {
          qx = cx
          qy = cy
          break
        }
      }
    }

    positions[index * 3] = qx
    positions[index * 3 + 1] = qy
    positions[index * 3 + 2] = -(0.9 + random() * 3.7)

    const tint = random()
    const entry = STAR_TINTS.find((item) => tint <= item.limit) ?? STAR_TINTS[0]
    colors[index * 3] = entry.color.r
    colors[index * 3 + 1] = entry.color.g
    colors[index * 3 + 2] = entry.color.b

    if (isGuide) {
      /* Stelle hero: punto di ~1.5px, raggi a croce lunghi 7–18px per lato. */
      const big = random()
      sizes[index] = 13 + big * big * 22
      alphas[index] = 0.8 + random() * 0.2
      glows[index] = 0.25 + random() * 0.15
    } else if (isMedium) {
      /* Stelle medie: size 1.5–2.6px, alpha 0.70–0.95. */
      sizes[index] = 1.5 + random() * 1.1
      alphas[index] = 0.70 + random() * 0.25
    } else {
      /* 800 micro-stelle: size 0.8–1.3px, alpha 0.40–0.85. */
      sizes[index] = 0.8 + random() * 0.5
      alphas[index] = 0.40 + random() * 0.45
    }
    layers[index] = isGuide ? STAR_LAYER_GUIDE : isMedium ? STAR_LAYER_MEDIUM : STAR_LAYER_FINE
    /* Twinkle lentissimo: solo ~25% delle stelle pulsa (±12%, 0.25–0.6 Hz). */
    if (random() < STAR_TWINKLE_SHARE) {
      twinkleAmp[index] = STAR_TWINKLE_AMP
      twinkleRate[index] =
        (STAR_TWINKLE_MIN_HZ + random() * (STAR_TWINKLE_MAX_HZ - STAR_TWINKLE_MIN_HZ)) * Math.PI * 2
      twinklePhase[index] = random() * Math.PI * 2
    }
  }

  return { positions, colors, sizes, alphas, glows, layers, twinklePhase, twinkleRate, twinkleAmp }
}

const STARFIELD = createStarfield()

/* Pulviscolo cosmico 3D: ~120 particelle morbide in un volume reale
   (z tra -18 e -2.5), lontane dal titolo centrale. La parallasse è per profondità
   (attributo aParallax): il piano vicino si muove molto di più di quello lontano. */
function createDust() {
  let value = 0x9e3779b9
  const random = () => {
    value = (value * 1664525 + 1013904223) >>> 0
    return value / 4294967296
  }
  const count = SKY_DUST_COUNT
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  const sizes = new Float32Array(count)
  const alphas = new Float32Array(count)
  const parallax = new Float32Array(count)

  for (let index = 0; index < count; index += 1) {
    let x = 0
    let y = 0
    for (let attempt = 0; attempt < 12; attempt += 1) {
      x = (random() * 2 - 1) * 2.55
      y = (random() * 2 - 1) * 1.55
      /* Fuori dal cerchio centrale del titolo No Reset (resta valido anche dopo la deriva orbitale). */
      if (Math.hypot(x, y) > 1.05) break
    }
    const z = -2.5 - random() * 15.5
    const near = (z + 18) / 15.5 /* 1 = vicino (z=-2.5), 0 = lontano (z=-18). */
    positions[index * 3] = x
    positions[index * 3 + 1] = y
    positions[index * 3 + 2] = z

    const tint = random()
    const entry = DUST_TINTS.find((item) => tint <= item.limit) ?? DUST_TINTS[0]
    colors[index * 3] = entry.color.r
    colors[index * 3 + 1] = entry.color.g
    colors[index * 3 + 2] = entry.color.b

    sizes[index] = 2.5 + near * 6.5 + random() * 2.0
    alphas[index] = 0.08 + random() * 0.14
    parallax[index] = 0.6 + near * 2.6
  }

  return { positions, colors, sizes, alphas, parallax }
}

const DUST = createDust()

/* Polvere spaziale vicina alla camera: poche micro-particelle sfuocate (THREE.Points)
   che danno profondità reale durante il dolly-in, senza render target extra. */
function createNearDust() {
  let value = 0x243f6a88
  const random = () => {
    value = (value * 1664525 + 1013904223) >>> 0
    return value / 4294967296
  }
  const count = 64
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  const sizes = new Float32Array(count)
  const alphas = new Float32Array(count)
  for (let index = 0; index < count; index += 1) {
    positions[index * 3] = (random() * 2 - 1) * 1.7
    positions[index * 3 + 1] = (random() * 2 - 1) * 1.08
    /* z tra 2.6 e 4.3 (camera a z = 5): vicinissime all'obiettivo. */
    positions[index * 3 + 2] = 2.6 + random() * 1.7
    const tint = random()
    const entry = DUST_PALETTE.find((item) => tint <= item.limit) ?? DUST_PALETTE[0]
    colors[index * 3] = entry.color.r
    colors[index * 3 + 1] = entry.color.g
    colors[index * 3 + 2] = entry.color.b
    sizes[index] = 9 + random() * 18
    alphas[index] = 0.04 + random() * 0.09
  }
  return { positions, colors, sizes, alphas }
}

const NEAR_DUST = createNearDust()

function sampleState(focus, states, centers) {
  if (states.length === 0) return null
  if (centers.length === 0) return { ...states[0] }
  if (focus <= centers[0]) return { ...states[0] }

  const last = Math.min(centers.length, states.length) - 1
  if (focus >= centers[last]) return { ...states[last] }

  for (let index = 0; index < last; index += 1) {
    if (focus < centers[index + 1]) {
      const span = centers[index + 1] - centers[index]
      const linear = span > 0 ? (focus - centers[index]) / span : 0
      const eased = linear * linear * (3 - 2 * linear)
      const from = states[index]
      const to = states[index + 1]
      const result = {}
      for (const key of MOVE_KEYS) {
        result[key] = from[key] + (to[key] - from[key]) * eased
      }
      return result
    }
  }

  return { ...states[last] }
}

export default function EarthBackground({ introPhase = 'done' }) {
  const containerRef = useRef(null)
  const introPhaseRef = useRef(introPhase)

  useEffect(() => {
    introPhaseRef.current = introPhase
  }, [introPhase])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return undefined

    let disposed = false
    let cleanup = null

    const canvas = document.createElement('canvas')
    canvas.className = 'earth-bg__canvas'
    canvas.setAttribute('aria-hidden', 'true')
    container.appendChild(canvas)

    let removeSkyClick = () => {}

    async function boot() {
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
      let renderer

      try {
        renderer = new WebGLRenderer({
          canvas,
          alpha: true,
          antialias: true,
          powerPreference: 'high-performance',
        })
      } catch {
        canvas.remove()
        return
      }

      renderer.setClearColor(0x000000, 0)
      /* Filmic ACES: alte luci cinematografiche e ambra notturna compresse senza clipping. */
      renderer.toneMapping = ACESFilmicToneMapping
      /* Gate in eclissi: exposure 0.62; sale fluidamente a 1.0 durante l'alba. */
      renderer.toneMappingExposure = introPhaseRef.current === 'done' ? 1.0 : GATE_EXPOSURE
      /* Pixel ratio adattivo: 1.5× in gate/film/Hero, 1.25× in scroll, 1.0× in scroll rapido. */
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))

      const loader = new TextureLoader()
      let textures
      try {
        /* Solo le 5 texture della Terra: la Via Lattea è 100% procedurale in shader. */
        const [day, clouds, normal, specular, night] = await Promise.all([
          loader.loadAsync('/textures/earth/earth_day.jpg'),
          loader.loadAsync('/textures/earth/earth_clouds.png'),
          loader.loadAsync('/textures/earth/earth_normal.jpg'),
          loader.loadAsync('/textures/earth/earth_specular.jpg'),
          loader.loadAsync('/textures/earth/earth_night.png'),
        ])
        textures = { day, clouds, normal, specular, night }
      } catch {
        renderer.dispose()
        canvas.remove()
        return
      }

      if (disposed) {
        Object.values(textures).forEach((texture) => texture.dispose())
        renderer.dispose()
        return
      }

      /* Nitidezza massima su Terra e nuvole: anisotropia massima, mipmap trilineari
         (LinearMipmapLinear) e filtro di ingrandimento lineare. */
      const maxAnisotropy = renderer.capabilities.getMaxAnisotropy()
      for (const texture of Object.values(textures)) {
        texture.wrapS = RepeatWrapping
        texture.anisotropy = Math.min(16, maxAnisotropy)
        texture.generateMipmaps = true
        texture.minFilter = LinearMipmapLinearFilter
        texture.magFilter = LinearFilter
      }
      textures.day.colorSpace = SRGBColorSpace
      textures.clouds.colorSpace = SRGBColorSpace
      textures.night.colorSpace = SRGBColorSpace

      const scene = new Scene()
      const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 200)
      camera.position.z = 5

      /* ---------- Cielo profondo: Via Lattea FOTOGRAFICA su Sfera BackSide ----------
         La camera è dentro la sfera; il panorama equirettangolare è campionato con UV
         sferiche calcolate dalla direzione del pixel: zero bordi, zero tagli, cucitura
         u=0/1 sempre fuori campo. Nessuna sfocatura: le stelle sono già tolte dalla
         texture e vengono ridisegnate nitide qui sopra. */
      const skyGroup = new Group()
      skyGroup.rotation.order = 'ZXY'
      skyGroup.rotation.z = SKY_ANGLE
      /* Dietro stelle e Terra nel mondo: la sfera racchiude sempre la camera. */
      skyGroup.position.z = SKY_Z
      scene.add(skyGroup)

      const skyUniforms = {
        uMap: { value: null },
        /* 0 → 1 quando il panorama è caricato (fade-in, mai un frame grigio). */
        uReady: { value: 0 },
        uOpacity: { value: SKY_HERO_LEVEL },
        uCenterDim: { value: 0 },
        uTime: { value: 0 },
        uReveal: { value: 0 },
        uAspect: { value: 1 },
        /* Radianti per pixel al centro: le stelle restano ~1px a ogni risoluzione. */
        uPx: { value: 0.0008 },
        /* Inclinazione FISSA della fascia (~30°) + micro-rotazione mouse/scroll. */
        uSkyRot: { value: SKY_ANGLE },
        /* Deriva della volta lungo la banda (radianti di longitudine). */
        uSpin: { value: 0 },
        /* Parallasse mouse/scroll in radianti (lon, lat). */
        uPan: { value: new Vector2(0, 0) },
        /* sRGB grezzo (toneMapped false, zero colorspace_fragment). */
        uVoid: { value: srgbVec(1, 2, 6) },
      }
      const skyGeometry = new SphereGeometry(SKY_RADIUS, 48, 32)
      const skyMaterial = new ShaderMaterial({
        uniforms: skyUniforms,
        side: BackSide,
        vertexShader: `
          varying vec2 vSkyScreen;
          varying vec2 vSkyNdc;
          void main() {
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            vSkyNdc = gl_Position.xy / gl_Position.w;
            vSkyScreen = vSkyNdc * 0.5 + 0.5;
          }
        `,
        fragmentShader: `
          uniform sampler2D uMap;
          uniform float uReady;
          uniform float uOpacity;
          uniform float uCenterDim;
          uniform float uTime;
          uniform float uReveal;
          uniform float uAspect;
          uniform float uPx;
          uniform float uSkyRot;
          uniform float uSpin;
          uniform vec2 uPan;
          uniform vec3 uVoid;
          varying vec2 vSkyScreen;
          varying vec2 vSkyNdc;

          const float PI = 3.14159265;
          /* Scala del panorama: lo schermo mostra ~120° di longitudine galattica. */
          const float SKY_K = 1.7;
          /* Nucleo galattico a destra lungo la banda, fuori da No Reset / EARTH OS. */
          const float CORE_LON = 0.40;

          vec3 skyHash3(vec2 p) {
            vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
            q += dot(q, q.yxz + 33.33);
            return fract((q.xxy + q.yzz) * q.zyx);
          }

          float skyNoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(skyHash3(i).x, skyHash3(i + vec2(1.0, 0.0)).x, f.x),
                       mix(skyHash3(i + vec2(0.0, 1.0)).x, skyHash3(i + vec2(1.0)).x, f.x), f.y);
          }

          /* Una stella per cella (jitter 60%), profilo gaussiano di ~1px. La cella è
             in pixel così la densità a schermo non cambia con la risoluzione; la
             magnitudine al cubo lascia quasi tutte le stelle tenui. */
          float starField(vec2 g, float cellPx, float density, out float tint) {
            float cell = uPx * cellPx;
            vec2 c = g / cell;
            vec2 id = floor(c);
            vec3 h = skyHash3(mod(id, 1024.0) + 17.0);
            tint = h.y;
            if (h.z > density) return 0.0;
            vec2 dd = g - (id + 0.2 + h.xy * 0.6) * cell;
            float sigma = uPx * 0.55;
            float b = exp(-dot(dd, dd) / (2.0 * sigma * sigma));
            float mag = fract(h.x * 17.31 + h.y * 9.17);
            float tw = 0.88 + 0.12 * sin(uTime * (0.7 + h.y * 1.3) + h.x * 40.0);
            /* Poche stelle lampeggiano: un guizzo breve ogni tanto. */
            float flash = step(h.x, 0.1) * pow(max(sin(uTime * (0.8 + h.y * 1.6) + h.x * 190.0), 0.0), 28.0);
            return b * ((0.12 + 0.88 * mag * mag * mag) * tw + flash * 1.5);
          }

          vec3 starTint(float t) {
            if (t < 0.5) return vec3(0.90, 0.94, 1.0);
            if (t < 0.8) return vec3(1.0, 0.96, 0.92);
            return vec3(0.66, 0.78, 0.96);
          }

          void main() {
            /* Direzione 3D dal pixel con FOV verticale ~45° (tan 22.5° = 0.4142),
               ruotata di uSkyRot: la banda va dal basso-sinistra all'alto-destra. */
            vec3 raw = normalize(vec3(vSkyNdc.x * uAspect * 0.4142, vSkyNdc.y * 0.4142, -1.0));
            float ca = cos(uSkyRot);
            float sa = sin(uSkyRot);
            vec3 d = vec3(raw.x * ca + raw.y * sa, -raw.x * sa + raw.y * ca, raw.z);

            float lon = atan(d.x, -d.z) + uPan.x;
            float lat = asin(clamp(d.y, -1.0, 1.0)) + uPan.y + 0.018 * sin(lon * 2.3 + 0.5);
            float gl = (lon - CORE_LON + uSpin) * SKY_K;
            float gb = lat * SKY_K;
            /* u senza fract(): ci pensa RepeatWrapping, così il livello mipmap resta continuo. */
            vec2 uv = vec2(0.5 + gl / (2.0 * PI), 0.5 + gb / PI);
            /* Il gas si muove: distorsione lenta più un secondo velo che scorre. */
            vec2 flowAt = uv * vec2(16.0, 10.0);
            vec2 flow = vec2(skyNoise(flowAt + vec2(uTime * 0.13, 0.0)),
                             skyNoise(flowAt + vec2(31.0, -uTime * 0.11))) - 0.5;
            vec3 neb = max(texture2D(uMap, uv + flow * 0.007).rgb - 1.0 / 255.0, 0.0);
            vec3 veil = max(texture2D(uMap, uv * vec2(1.0, 1.07) + vec2(uTime * 0.0024, -0.035) - flow * 0.012).rgb - 2.0 / 255.0, 0.0);
            neb += veil * (0.13 + 0.1 * sin(uTime * 0.31 + gl * 4.0));
            neb *= 1.0 - smoothstep(0.42, 0.50, abs(uv.y - 0.5));

            /* Quando il cielo è attenuato (scroll) i toni caldi virano al blu:
               oro scuro dietro le card si leggerebbe come marrone. */
            float lum = dot(neb, vec3(0.2126, 0.7152, 0.0722));
            neb = mix(lum * vec3(0.72, 0.98, 1.45), neb, mix(0.25, 1.0, smoothstep(0.24, 0.66, uOpacity)));
            /* Onde di luce che risalgono la banda verso il nucleo. */
            float along = exp(-gb * gb / 0.07);
            neb *= 1.0 + along * (0.15 * sin(gl * 5.5 - uTime * 0.75) + 0.08 * sin(gl * 13.0 - uTime * 1.3));
            /* All'apertura la banda si accende dal nucleo verso le estremità. */
            neb *= 1.0 - smoothstep(uReveal * 4.6 - 0.9, uReveal * 4.6, abs(gl - 0.1));

            /* Due strati di stelle: campo diffuso ovunque + fitto dentro la banda,
               che si dirada sopra le corsie di polvere. */
            vec2 g = vec2(lon + uSpin, lat);
            float t1;
            float t2;
            float sky1 = starField(g, 7.0, 0.20, t1);
            float inBand = exp(-gb * gb / 0.075);
            float dense = smoothstep(0.015, 0.22, lum);
            float sky2 = starField(g + 0.37, 3.6, inBand * (0.07 + 0.45 * dense), t2);
            vec3 stars = starTint(t1) * sky1 * 0.80 + starTint(t2) * sky2 * (0.30 + 0.45 * dense);

            /* Angoli: la nebulosa sfuma al nero #010206, le stelle restano. */
            float corner = length(vSkyScreen - 0.5) / 0.7071;
            neb *= 1.0 - smoothstep(0.85, 0.995, corner);
            vec3 sky = (neb + stars) * uOpacity * uReady;

            /* Ellisse stretta dietro "No Reset / per la Terra". */
            vec2 block = (vSkyScreen - vec2(0.5, 0.64)) / vec2(0.21, 0.30);
            float heroFade = mix(0.68, 1.0, smoothstep(0.35, 1.20, length(block)));
            sky *= mix(1.0, heroFade, uCenterDim);

            /* Dither solo dove c'è cielo: il vuoto resta esattamente #010206. */
            float n1 = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
            float n2 = fract(sin(dot(gl_FragCoord.xy, vec2(39.3468, 11.135))) * 24634.6345);
            float dither = (n1 + n2 - 1.0) * (0.8 / 255.0);
            dither *= smoothstep(0.0, 2.0 / 255.0, max(sky.r, max(sky.g, sky.b)));
            gl_FragColor = vec4(clamp(uVoid + sky + dither, 0.0, 1.0), 1.0);
          }
        `,
        /* Cielo opaco nel pass opaco (renderOrder -10, prima della Terra): non scrive
           depth, quindi niente può venire "mangiato" dalla sfera. */
        transparent: false,
        depthTest: false,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      })
      const skyDome = new Mesh(skyGeometry, skyMaterial)
      skyDome.frustumCulled = false
      skyDome.renderOrder = -10
      skyDome.visible = false
      skyGroup.add(skyDome)

      /* Panorama caricato a parte (~250 KB): la Terra parte subito, il cielo entra in
         dissolvenza appena pronto. RepeatWrapping su X, mipmap trilineari senza bias. */
      let skyTexture = null
      loader.loadAsync('/textures/milkyway.webp').then(
        (texture) => {
          if (disposed) {
            texture.dispose()
            return
          }
          texture.wrapS = RepeatWrapping
          texture.generateMipmaps = true
          texture.minFilter = LinearMipmapLinearFilter
          texture.magFilter = LinearFilter
          texture.anisotropy = Math.min(8, maxAnisotropy)
          texture.colorSpace = NoColorSpace
          skyTexture = texture
          skyUniforms.uMap.value = texture
          skyDome.visible = true
        },
        () => {},
      )

      /* ---------- Starfield 3D: stelle puntiformi cristalline (zero blob o alone) ---------- */
      const starGeometry = new BufferGeometry()
      starGeometry.setAttribute('position', new BufferAttribute(STARFIELD.positions, 3))
      starGeometry.setAttribute('aColor', new BufferAttribute(STARFIELD.colors, 3))
      starGeometry.setAttribute('aSize', new BufferAttribute(STARFIELD.sizes, 1))
      starGeometry.setAttribute('aAlpha', new BufferAttribute(STARFIELD.alphas, 1))
      starGeometry.setAttribute('aGlow', new BufferAttribute(STARFIELD.glows, 1))
      starGeometry.setAttribute('aLayer', new BufferAttribute(STARFIELD.layers, 1))
      starGeometry.setAttribute('aTwinklePhase', new BufferAttribute(STARFIELD.twinklePhase, 1))
      starGeometry.setAttribute('aTwinkleRate', new BufferAttribute(STARFIELD.twinkleRate, 1))
      starGeometry.setAttribute('aTwinkleAmp', new BufferAttribute(STARFIELD.twinkleAmp, 1))
      const skyStarUniforms = {
        uAspect: { value: 1 },
        uPointScale: { value: 1 },
        uDim: { value: 1 },
        uTime: { value: 0 },
        uWarp: { value: 0 },
        uParallax: { value: new Vector2(0, 0) },
      }
      const starMaterial = new ShaderMaterial({
        uniforms: skyStarUniforms,
        vertexShader: `
          attribute vec3 aColor;
          attribute float aSize;
          attribute float aAlpha;
          attribute float aGlow;
          attribute float aLayer;
          attribute float aTwinklePhase;
          attribute float aTwinkleRate;
          attribute float aTwinkleAmp;
          uniform float uAspect;
          uniform float uPointScale;
          uniform float uDim;
          uniform float uTime;
          uniform float uWarp;
          uniform vec2 uParallax;
          varying float vStretch;
          varying vec3 vColor;
          varying float vAlpha;
          varying float vGlow;
          varying float vSize;
          void main() {
            /* Posizione in coordinate schermo normalizzate → mondo reale.
               Parallasse a piani: fini 0.25×, medie 0.45×, guide 0.35× (Terra 1.0×). */
            vec3 p = vec3(position.x * uAspect + uParallax.x * aLayer, position.y + uParallax.y * aLayer, position.z);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
            float twinkle = 1.0 + aTwinkleAmp * sin(uTime * aTwinkleRate + aTwinklePhase);
            /* Le hero (aGlow > 0) pulsano anche di scala (±7%). */
            float twinkleScale = 1.0 + aTwinkleAmp * 0.22 * sin(uTime * aTwinkleRate + aTwinklePhase);
            gl_PointSize = aSize * uPointScale * mix(1.0, twinkleScale, step(0.001, aGlow));
            /* Scorrendo veloce le stelle si allungano in scie verticali. */
            vStretch = 1.0 + uWarp * 4.0;
            vSize = gl_PointSize;
            gl_PointSize *= 1.0 + uWarp * 2.4;
            vSize = gl_PointSize;
            vColor = aColor;
            vGlow = aGlow;
            vAlpha = clamp(aAlpha * uDim * twinkle, 0.0, 1.0);
          }
        `,
        fragmentShader: `
          varying vec3 vColor;
          varying float vAlpha;
          varying float vGlow;
          varying float vSize;
          varying float vStretch;
          void main() {
            vec2 c = (gl_PointCoord - vec2(0.5)) * vec2(vStretch, 1.0);
            float d = length(c) * 2.0;
            float core;
            float alpha;
            if (vGlow > 0.0) {
              /* Stella hero: nucleo piccolo, alone corto e raggi larghi ~1px. */
              vec2 p = c * vSize;
              float r = length(p);
              float halfSize = vSize * 0.5;
              float sigma = max(vSize * 0.04, 1.1);
              core = exp(-r * r / (2.0 * sigma * sigma));
              float halo = exp(-r / (vSize * 0.075)) * 0.36;
              float fx = max(1.0 - abs(p.x) / halfSize, 0.0);
              float fy = max(1.0 - abs(p.y) / halfSize, 0.0);
              float spikes = exp(-abs(p.y) / 0.8) * pow(fx, 2.4) + exp(-abs(p.x) / 0.8) * pow(fy, 2.4);
              alpha = clamp((core + halo + spikes * 0.7) * vAlpha, 0.0, 1.0);
            } else {
              if (d > 1.0) discard;
              core = smoothstep(1.0, 0.0, d);
              core = core * core * core;
              alpha = clamp(core * vAlpha, 0.0, 1.0);
            }
            gl_FragColor = vec4(vColor * (0.95 + 0.16 * core + vGlow * 0.45), alpha);
            #include <colorspace_fragment>
          }
        `,
        transparent: true,
        /* Stelle nitide sopra #010206: il cielo non scrive depth (non può mangiarle),
           depthTest resta attivo solo perché la Terra (pass opaco, disegnata prima) le
           copra: con depthTest false le stelle comparivano SOPRA il disco terrestre. */
        depthTest: true,
        depthWrite: false,
        blending: AdditiveBlending,
      })
      const skyStars = new Points(starGeometry, starMaterial)
      skyStars.frustumCulled = false
      skyStars.renderOrder = -5
      /* Lo starfield vive fuori da skyGroup: le stelle stanno a z negative, davanti al piano
         della Via Lattea (SKY_Z) e dietro la Terra. */
      const starsTilt = new Group()
      starsTilt.add(skyStars)
      scene.add(starsTilt)

      /* Le stelle hero condividono i buffer ma non ruotano con la volta. */
      starGeometry.setDrawRange(0, GUIDE_START)
      const heroStarGeometry = new BufferGeometry()
      Object.entries(starGeometry.attributes).forEach(([name, attribute]) => heroStarGeometry.setAttribute(name, attribute))
      heroStarGeometry.setDrawRange(GUIDE_START, STAR_GUIDE_COUNT)
      const heroStars = new Points(heroStarGeometry, starMaterial)
      heroStars.frustumCulled = false
      heroStars.renderOrder = -5
      scene.add(heroStars)

      /* Stelle cadenti (pool di 2): scia conica sottile, testa bianco-azzurra
         → coda viola sfumata. Prima scia dopo 1.5–2.5s, poi una ogni 3.5–6.5s,
         durata 0.55–0.85s, start/end sempre dentro lo schermo, lontani da navbar e No Reset. */
      const meteorGeometry = new PlaneGeometry(1, 1)
      const shootPool = []
      for (let index = 0; index < SHOOT_POOL; index += 1) {
        const uniforms = { uFade: { value: 0 }, uRatio: { value: 14 } }
        const material = new ShaderMaterial({
          uniforms,
          vertexShader: `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            uniform float uFade;
            uniform float uRatio;
            varying vec2 vUv;
            void main() {
              /* Coda a x=0, testa a x=0.95 (resta spazio per l'alone). q = -1..1. */
              float x = vUv.x;
              float q = (vUv.y - 0.5) * 2.0;
              float d = length(vec2((x - 0.95) * uRatio * 2.0, q));
              float head = exp(-d * d * 20.0) + 0.42 * exp(-d * 3.4);
              float width = mix(0.04, 0.17, x * x);
              float body = 1.0 - smoothstep(0.94, 0.96, x);
              float tail = exp(-q * q / (width * width)) * pow(x, 1.6) * body;
              float glow = exp(-abs(q) * 4.5) * x * x * x * 0.26 * body;
              vec3 col = mix(vec3(0.52, 0.56, 1.0), vec3(0.95, 0.98, 1.0), smoothstep(0.45, 0.93, x));
              float alpha = clamp(head + tail + glow, 0.0, 1.0) * uFade;
              if (alpha < 0.003) discard;
              gl_FragColor = vec4(col, alpha);
            }
          `,
          transparent: true,
          depthTest: true,
          depthWrite: false,
          blending: AdditiveBlending,
          toneMapped: false,
        })
        const mesh = new Mesh(meteorGeometry, material)
        mesh.visible = false
        mesh.frustumCulled = false
        mesh.renderOrder = -4
        scene.add(mesh)
        shootPool.push({
          material,
          mesh,
          uniforms,
          active: false,
          start: 0,
          dur: 0.8,
          sx: 0,
          sy: 0,
          ex: 0,
          ey: 0,
          thick: 0.005,
        })
      }

      const assembly = new Group()
      scene.add(assembly)

      const tilt = new Group()
      tilt.rotation.z = -0.2
      assembly.add(tilt)

      /* ---------- Terra: shader giorno/notte con luci delle città ---------- */
      const sunVec = LIGHT_STATES[0].dir.clone()
      const earthGeometry = new SphereGeometry(1, 96, 64)
      const earthUniforms = {
        uDayMap: { value: textures.day },
        uNightMap: { value: textures.night },
        uNormalMap: { value: textures.normal },
        uSpecMap: { value: textures.specular },
        uSunDir: { value: sunVec },
        uDayIntensity: { value: 0.94 },
        uNightIntensity: { value: 1.9 },
        uAtmoColor: { value: new Color('#58b8ff') },
        uAtmoIntensity: { value: 1 },
        uGate: { value: 1 },
        uTime: { value: 0 },
        uDawn: { value: 0 },
      }
      const earthMaterial = new ShaderMaterial({
        uniforms: earthUniforms,
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vWorldNormal;
          varying vec3 vWorldPos;
          void main() {
            vUv = uv;
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vWorldPos = worldPos.xyz;
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: `
          uniform sampler2D uDayMap;
          uniform sampler2D uNightMap;
          uniform sampler2D uNormalMap;
          uniform sampler2D uSpecMap;
          uniform vec3 uSunDir;
          uniform float uDayIntensity;
          uniform float uNightIntensity;
          uniform vec3 uAtmoColor;
          uniform float uAtmoIntensity;
          uniform float uGate;
          uniform float uTime;
          uniform float uDawn;
          varying vec2 vUv;
          varying vec3 vWorldNormal;
          varying vec3 vWorldPos;

          /* Normal mapping senza tangenti precalcolate (cotangent frame). */
          vec3 perturbNormal(vec3 N, vec3 p, vec2 uv, vec3 mapN) {
            vec3 dp1 = dFdx(p);
            vec3 dp2 = dFdy(p);
            vec2 duv1 = dFdx(uv);
            vec2 duv2 = dFdy(uv);
            vec3 dp2perp = cross(dp2, N);
            vec3 dp1perp = cross(N, dp1);
            vec3 T = dp2perp * duv1.x + dp1perp * duv2.x;
            vec3 B = dp2perp * duv1.y + dp1perp * duv2.y;
            float invmax = inversesqrt(max(dot(T, T), dot(B, B)));
            return normalize(mat3(T * invmax, B * invmax, N) * mapN);
          }

          void main() {
            vec3 Ngeo = normalize(vWorldNormal);
            vec3 V = normalize(cameraPosition - vWorldPos);
            vec3 L = normalize(uSunDir);

            /* Rilievo un filo più marcato (prima 0.9) e micro-contrasto leggero sull'albedo. */
            vec3 mapN = texture2D(uNormalMap, vUv).xyz * 2.0 - 1.0;
            mapN.xy *= 1.05;
            vec3 N = perturbNormal(Ngeo, vWorldPos, vUv, mapN);

            vec3 dayTex = pow(texture2D(uDayMap, vUv).rgb, vec3(1.05));
            vec3 nightTex = texture2D(uNightMap, vUv).rgb;
            float ocean = texture2D(uSpecMap, vUv).r;

            float ndl = dot(N, L);
            float ndlGeo = dot(Ngeo, L);

            /* Giorno: luce direzionale netta, terminatore più deciso. */
            float dayMask = smoothstep(-0.06, 0.1, ndl);
            float dayDiffuse = max(ndl, 0.0);
            /* Luce ambiente: 0.02 in pagina, 0.005 sul Gate (eclissi quasi totale). */
            float ambientDay = mix(0.02, 0.005, uGate);
            vec3 dayColor = dayTex * (ambientDay + 1.0 * pow(dayDiffuse, 0.86)) * uDayIntensity;

            /* Terminator caldo-ambra: fascia stretta oro/ambra desaturata tra notte e giorno. */
            float termBand = smoothstep(-0.18, 0.14, ndl) * (1.0 - smoothstep(0.14, 0.40, ndl));
            vec3 amber = mix(vec3(0.961, 0.620, 0.043), vec3(0.984, 0.573, 0.235), smoothstep(-0.18, 0.14, ndl));
            dayColor += dayTex * amber * termBand * 0.22;

            /* Ocean Specular Glint: lobo speculare stretto (pow 96) e intensità -35%,
               così l'acqua brilla come una scia netta e non come una macchia lattiginosa. */
            vec3 H = normalize(L + V);
            vec3 R = reflect(-L, N);
            float glint = pow(max(dot(R, V), 0.0), 96.0) * ocean;
            float spec = pow(max(dot(N, H), 0.0), 26.0) * ocean;
            float sheen = pow(max(dot(N, H), 0.0), 8.0) * ocean * 0.05;
            vec3 specColor = vec3(0.72, 0.87, 1.0) * (glint * 0.42 + spec * 0.09 + sheen) * dayMask * uDayIntensity;
            /* Oceani più profondi e blu. */
            dayColor = mix(dayColor, dayColor * vec3(0.72, 0.99, 1.42), ocean * 0.75);

            /* Notte: luci delle città ambra dolce, solo sul lato in ombra. */
            float nightMask = 1.0 - smoothstep(-0.12, 0.06, ndlGeo);
            vec3 lights = nightTex * vec3(1.52, 0.98, 0.5) * uNightIntensity;
            /* Notte lunare: i continenti si leggono, le città tremolano appena. */
            vec3 nightColor = dayTex * vec3(0.05, 0.1, 0.21) * (1.0 - dayMask) * mix(0.55, 0.42, uGate);
            float cell = fract(sin(dot(floor(vUv * vec2(900.0, 450.0)), vec2(12.9898, 78.233))) * 43758.5453);
            nightColor += lights * nightMask * (0.86 + 0.28 * sin(uTime * (1.2 + cell * 2.5) + cell * 60.0));

            /* All'alba i continenti in ombra si spengono; le città restano vive. */
            vec3 color = dayColor * mix(0.66, 1.0, dayMask) * (1.0 - 0.45 * uDawn) + specColor + nightColor * (1.0 - 0.25 * uDawn);

            /* Riflesso atmosferico Fresnel sul bordo, più vivo dove arriva il Sole. */
            float fres = pow(1.0 - max(dot(Ngeo, V), 0.0), 4.1);
            float litLimb = 0.12 + 0.88 * smoothstep(-0.38, 0.46, ndlGeo);
            color += uAtmoColor * fres * litLimb * uAtmoIntensity * 0.48;
            color += uAtmoColor * pow(1.0 - max(dot(Ngeo, V), 0.0), 2.2) * litLimb * uAtmoIntensity * 0.16 * (1.0 - uGate);

            /* Aurora: fascia verde a tendine sopra i 65° nord, solo sul lato notte. */
            float wave = vUv.y - 0.862 - 0.012 * sin(vUv.x * 38.0 + uTime * 0.28);
            float curtain = 0.5 + 0.5 * sin(vUv.x * 170.0 + 3.0 * sin(vUv.x * 47.0 - uTime * 0.8));
            float aurora = exp(-wave * wave / 0.00018) * (0.3 + 0.7 * curtain * curtain);
            color += mix(vec3(0.05, 0.62, 0.42), vec3(0.28, 0.3, 0.75), smoothstep(-0.004, 0.022, wave)) * aurora * nightMask * 0.15;

            /* Compressione delle alte luci: il lato illuminato resta ricco di dettaglio. */
            color = color / (1.0 + color * 0.2);

            gl_FragColor = vec4(color, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
        transparent: false,
        depthTest: true,
        depthWrite: true,
      })
      const earth = new Mesh(earthGeometry, earthMaterial)
      earth.rotation.y = -0.6
      earth.renderOrder = 0
      tilt.add(earth)

      /* ---------- Nuvole: layer separato, raggio maggiore e rotazione propria ---------- */
      const cloudGeometry = new SphereGeometry(1.014, 84, 56)
      const cloudUniforms = {
        uMap: { value: textures.clouds },
        uSunDir: { value: sunVec },
        uOpacity: { value: 0.94 },
        uDrift: { value: 0 },
        uGate: { value: 1 },
      }
      const cloudMaterial = new ShaderMaterial({
        uniforms: cloudUniforms,
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vWorldNormal;
          varying vec3 vWorldPos;
          void main() {
            vUv = uv;
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vWorldPos = worldPos.xyz;
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: `
          uniform sampler2D uMap;
          uniform vec3 uSunDir;
          uniform float uOpacity;
          uniform float uDrift;
          uniform float uGate;
          varying vec2 vUv;
          varying vec3 vWorldNormal;
          varying vec3 vWorldPos;
          void main() {
            /* Leggero sfasamento orizzontale: le nuvole scivolano più lente della rotazione. */
            vec4 cloud = texture2D(uMap, vUv + vec2(uDrift, 0.0));
            /* Le nuvole finiscono sul disco: oltre l'orizzonte niente anello grigio. */
            float facing = dot(normalize(vWorldNormal), normalize(cameraPosition - vWorldPos));
            float alpha = cloud.a * uOpacity * smoothstep(0.1, 0.34, facing);
            if (alpha < 0.004) discard;

            vec3 N = normalize(vWorldNormal);
            float ndl = dot(N, normalize(uSunDir));
            float day = smoothstep(-0.2, 0.32, ndl);
            float term = smoothstep(-0.25, 0.0, ndl) * (1.0 - smoothstep(0.02, 0.28, ndl));
            /* Leggera ombra proiettata in direzione opposta al sole (offset UV). */
            float shade = texture2D(uMap, vUv - vec2(0.007, 0.002)).a;

            /* Gate: nuvole quasi invisibili (darkLit 0.015, litFloor 0.02, alpha 0.02):
               solo un accenno di volume notturno, mai una facciata bianca prima dell'alba. */
            vec3 darkLit = vec3(0.1, 0.19, 0.36) * mix(1.0, 0.015, uGate);
            vec3 lit = mix(darkLit, vec3(1.0, 0.985, 0.96), day);
            lit = mix(lit, vec3(1.0, 0.62, 0.42), term * 0.45);
            float litFloor = mix(0.62 + 0.38 * max(ndl, 0.0), 0.02, uGate);
            vec3 color = lit * litFloor;
            color *= mix(1.0, 0.82, smoothstep(0.18, 0.7, shade) * day);

            gl_FragColor = vec4(color, alpha * mix(mix(0.62, 0.02, uGate), 1.0, day));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
        transparent: true,
        depthTest: true,
        depthWrite: false,
        blending: NormalBlending,
      })
      const clouds = new Mesh(cloudGeometry, cloudMaterial)
      clouds.rotation.y = -0.6
      clouds.renderOrder = 1
      tilt.add(clouds)

      /* ---------- Rim atmosferico Fresnel, modulato dal Sole ---------- */
      const rimGeometry = new SphereGeometry(1.018, 84, 56)
      const rimUniforms = {
        uColor: { value: new Color('#7dd3fc') },
        uSunDir: { value: sunVec },
        uIntensity: { value: 0.7 },
        uGate: { value: 1 },
        uDawn: { value: 0 },
      }
      const rimMaterial = new ShaderMaterial({
        uniforms: rimUniforms,
        vertexShader: `
          varying vec3 vWorldNormal;
          varying vec3 vWorldPos;
          void main() {
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vWorldPos = worldPos.xyz;
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform vec3 uSunDir;
          uniform float uIntensity;
          uniform float uGate;
          uniform float uDawn;
          varying vec3 vWorldNormal;
          varying vec3 vWorldPos;
          void main() {
            vec3 N = normalize(vWorldNormal);
            vec3 V = normalize(cameraPosition - vWorldPos);
            vec3 L = normalize(uSunDir);
            float ndl = dot(N, L);
            /* Atmosfera Rayleigh + Mie morbida: doppio falloff graduale (zero bordo
               ciano elettrico tagliente) + Mie forward scattering che segue il sole. */
            float edge = 1.0 - max(dot(N, V), 0.0);
            float ray = pow(edge, mix(4.6, 3.4, uGate));
            float raySoft = pow(edge, mix(9.0, 6.5, uGate)) * 0.32;
            float fres = ray + raySoft;
            float inner = pow(edge, mix(12.0, 8.0, uGate)) * mix(0.34, 0.2, uGate);
            float day = smoothstep(-0.28, 0.5, ndl);
            float mie = pow(max(dot(L, -V), 0.0), 6.0) * smoothstep(-0.3, 0.6, ndl);
            vec3 color = mix(vec3(0.06, 0.22, 0.58), uColor, 0.25 + day * 0.6);
            color = mix(color, vec3(1.0, 0.78, 0.55), mie * 0.45);
            color = mix(color, vec3(0.86, 0.95, 1.0), inner / max(inner + 0.05, 0.0001) * (0.35 + day * 0.65));
            float glow = (fres * (0.05 + mix(0.44, 0.32, uGate) * (day + mie * 0.45)) + inner * (mix(0.32, 0.2, uGate) + day * mix(0.6, 0.46, uGate))) * uIntensity;
            /* Estinzione continua verso il bordo geometrico della sfera: alpha → 0
               prima del silhouette, zero anello o doppio bordo tagliato in alto. */
            float edgeFade = smoothstep(1.0, 0.82, edge);
            glow *= edgeFade;
            /* Gate: falce azzurra sul bordo alto, come un'alba dietro il pianeta. */
            /* Il picco cade esattamente sul limbo terrestre (edge ≈ 0.81), mai dentro il disco:
               così l'atmosfera è una sola e non un doppio anello. */
            float crest = pow(min(edge / 0.81, 1.0), 11.0) * smoothstep(0.0, 0.95, N.y) * uGate * edgeFade * 0.46;
            float alpha = clamp(glow + crest, 0.0, 1.0);
            vec3 mixed = (color * (0.45 + 0.55 * day) * glow + vec3(0.42, 0.74, 1.0) * crest) / max(glow + crest, 0.0001);
            gl_FragColor = vec4(mixed, alpha * (1.0 - 0.75 * uDawn));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: FrontSide,
      })
      const rim = new Mesh(rimGeometry, rimMaterial)
      rim.renderOrder = 3
      tilt.add(rim)

      /* ---------- Alone atmosferico esterno ---------- */
      const haloGeometry = new SphereGeometry(HALO_RATIO, 56, 40)
      const haloUniforms = {
        uSunDir: { value: sunVec },
        uInner: { value: 1 / HALO_RATIO },
        uIntensity: { value: 0.95 },
        uPower: { value: 2.7 },
        uGate: { value: 1 },
        uDawn: { value: 0 },
      }
      const haloMaterial = new ShaderMaterial({
        uniforms: haloUniforms,
        vertexShader: `
          varying vec3 vDirection;
          varying vec3 vWorldNormal;
          void main() {
            vDirection = normalize(position);
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uSunDir;
          uniform float uInner;
          uniform float uIntensity;
          uniform float uPower;
          uniform float uGate;
          uniform float uDawn;
          varying vec3 vDirection;
          varying vec3 vWorldNormal;
          void main() {
            float radius = length(vDirection.xy);
            float falloff = clamp((radius - uInner) / (1.0 - uInner), 0.0, 1.0);
            float ndl = dot(normalize(vWorldNormal), normalize(uSunDir));
            /* Blu profondo dal lato notte, azzurro atmosferico dal lato giorno. */
            float lightSide = smoothstep(-0.4, 0.55, ndl);
            vec3 color = mix(vec3(0.03, 0.13, 0.42), vec3(0.16, 0.46, 0.86), 0.25 + 0.75 * lightSide);
            /* L'alone parte sempre da 0 sul raggio della sfera (smoothstep 0 → 0.30)
               in tutti gli stati: nessun picco netto sul bordo, nessun doppio bordo. */
            float innerSoft = smoothstep(0.0, 0.30, falloff);
            float glow = innerSoft * pow(1.0 - falloff, uPower) * (0.5 + 0.5 * (1.0 - falloff));
            float wake = mix(0.2, 1.0, lightSide);
            /* Velo d'atmosfera appena oltre il limbo: azzurro, sfuma in pochi punti di raggio. */
            float air = exp(-falloff * 13.0) * mix(0.16, 1.0, lightSide) * mix(0.82, 0.5, uGate);
            float outer = glow * uIntensity * wake;
            float pageAlpha = clamp(outer + air, 0.0, 1.0);
            vec3 pagePre = (color * outer + vec3(0.12, 0.46, 1.0) * air) / max(outer + air, 0.0001) * pageAlpha;
            /* Gate: scattering a tre strati (filo chiaro, azzurro, blu profondo), sempre in calo. */
            float h = max(radius - uInner, 0.0) / uInner;
            float soft = exp(-h * 42.0) * 0.38 + exp(-h * 18.0) * 0.24 + exp(-h * 8.0) * 0.13;
            float gateAlpha = soft * smoothstep(1.0, 0.6, falloff) * mix(0.62, 1.0, lightSide);
            vec3 gateColor = mix(vec3(0.03, 0.12, 0.46), vec3(0.3, 0.62, 1.0), exp(-h * 24.0));
            float alpha = mix(pageAlpha, gateAlpha, uGate);
            vec3 pre = mix(pagePre, gateColor * gateAlpha, uGate);
            gl_FragColor = vec4(pre / max(alpha, 0.0001), alpha * (1.0 - 0.7 * uDawn));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
        transparent: true,
        blending: AdditiveBlending,
        depthTest: true,
        depthWrite: false,
        side: BackSide,
      })
      const halo = new Mesh(haloGeometry, haloMaterial)
      halo.renderOrder = 2
      assembly.add(halo)

      /* Nessun anello orbitale grigio attorno alla Terra: solo polvere 3D e alone. */

      /* Polvere spaziale in 3D (THREE.Points) con parallasse propria. */
      const dustGeometry = new BufferGeometry()
      dustGeometry.setAttribute('position', new BufferAttribute(DUST.positions, 3))
      dustGeometry.setAttribute('aColor', new BufferAttribute(DUST.colors, 3))
      dustGeometry.setAttribute('aSize', new BufferAttribute(DUST.sizes, 1))
      dustGeometry.setAttribute('aAlpha', new BufferAttribute(DUST.alphas, 1))
      dustGeometry.setAttribute('aParallax', new BufferAttribute(DUST.parallax, 1))
      const dustUniforms = { uPixelRatio: { value: 1 }, uParallax: { value: new Vector2(0, 0) }, uTime: { value: 0 } }
      const dustMaterial = new ShaderMaterial({
        uniforms: dustUniforms,
        vertexShader: `
          attribute float aSize;
          attribute float aAlpha;
          attribute float aParallax;
          attribute vec3 aColor;
          uniform float uPixelRatio;
          uniform vec2 uParallax;
          uniform float uTime;
          varying float vAlpha;
          varying vec3 vColor;
          void main() {
            vAlpha = aAlpha;
            vColor = aColor;
            /* Deriva a corrente curva (sway) + parallasse per profondità: il pulviscolo
               vicino (z=-2.5) si muove molto, quello lontano (z=-18) quasi fermo. */
            vec3 p = position;
            p.x += sin(uTime * 0.16 + position.y * 1.25 + position.z * 0.3) * 0.10 * aParallax;
            p.y += cos(uTime * 0.12 + position.x * 1.05 + position.z * 0.22) * 0.07 * aParallax;
            p.x += uParallax.x * aParallax;
            p.y += uParallax.y * aParallax;
            gl_PointSize = aSize * uPixelRatio;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: `
          varying float vAlpha;
          varying vec3 vColor;
          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            if (d > 0.5) discard;
            /* Bokeh morbidissimo: caduta gaussiana, nessun bordo duro. */
            float soft = 1.0 - smoothstep(0.0, 0.5, d);
            float alpha = pow(soft, 2.4) * vAlpha;
            if (alpha < 0.002) discard;
            gl_FragColor = vec4(vColor, alpha);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
        transparent: true,
        blending: AdditiveBlending,
        depthTest: true,
        depthWrite: false,
      })
      const dust = new Points(dustGeometry, dustMaterial)
      dust.frustumCulled = false
      dust.renderOrder = 5
      const dustGroup = new Group()
      dustGroup.add(dust)
      scene.add(dustGroup)

      /* Micro-particelle sfuocate vicine alla camera: bokeh morbidi in primo piano. */
      const nearDustGeometry = new BufferGeometry()
      nearDustGeometry.setAttribute('position', new BufferAttribute(NEAR_DUST.positions, 3))
      nearDustGeometry.setAttribute('aColor', new BufferAttribute(NEAR_DUST.colors, 3))
      nearDustGeometry.setAttribute('aSize', new BufferAttribute(NEAR_DUST.sizes, 1))
      nearDustGeometry.setAttribute('aAlpha', new BufferAttribute(NEAR_DUST.alphas, 1))
      const nearDustUniforms = { uPixelRatio: { value: 1 }, uOpacity: { value: 1 } }
      const nearDustMaterial = new ShaderMaterial({
        uniforms: nearDustUniforms,
        vertexShader: `
          attribute float aSize;
          attribute float aAlpha;
          attribute vec3 aColor;
          uniform float uPixelRatio;
          varying float vAlpha;
          varying vec3 vColor;
          void main() {
            vAlpha = aAlpha;
            vColor = aColor;
            gl_PointSize = aSize * uPixelRatio;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uOpacity;
          varying float vAlpha;
          varying vec3 vColor;
          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            if (d > 0.5) discard;
            float soft = 1.0 - smoothstep(0.0, 0.5, d);
            gl_FragColor = vec4(vColor, soft * soft * vAlpha * uOpacity);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
        transparent: true,
        blending: AdditiveBlending,
        depthTest: false,
        depthWrite: false,
      })
      const nearDust = new Points(nearDustGeometry, nearDustMaterial)
      nearDust.frustumCulled = false
      nearDust.renderOrder = 6
      const nearDustGroup = new Group()
      nearDustGroup.add(nearDust)
      scene.add(nearDustGroup)

      /* ---------- Alba orbitale (quad additivo): un arco sottile caldo-ambra che vira
         in azzurro lungo il limbo, e un piccolo riflesso anamorfico sul punto del Sole.
         Mai a tutta larghezza, mai raggi. ---------- */
      const fxScene = new Scene()
      const fxCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 10)
      fxCamera.position.z = 1
      const fxUniforms = {
        uDawn: { value: 0 },
        uSunAng: { value: -0.62 },
        uSpread: { value: 0.1 },
        uStreak: { value: 0 },
        uEarthCenter: { value: new Vector3(0.5, -0.6, 0.5) },
        uAspect: { value: 1 },
      }
      const fxMaterial = new ShaderMaterial({
        uniforms: fxUniforms,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = vec4(position.xy, 0.0, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uDawn;
          uniform float uSunAng;
          uniform float uSpread;
          uniform float uStreak;
          uniform vec3 uEarthCenter;
          uniform float uAspect;
          varying vec2 vUv;

          void main() {
            vec3 col = vec3(0.0);
            if (uDawn > 0.001 || uStreak > 0.001) {
              float R = max(uEarthCenter.z, 0.05);
              vec2 rel = vec2((vUv.x - uEarthCenter.x) * uAspect, vUv.y - uEarthCenter.y);
              float h = (length(rel) - R) / R;
              float ang = atan(rel.x, rel.y);
              float da = ang - uSunAng;
              float along = exp(-pow(da / max(uSpread, 0.02), 2.0));
              float near = exp(-pow(da / 0.38, 2.0));

              /* Filo di luce sul limbo + diffusione che sale verso il nero. */
              float line = exp(-abs(h) * (h > 0.0 ? 90.0 : 70.0));
              float air = exp(-max(h, 0.0) * 18.0) * smoothstep(-0.03, 0.004, h);
              float wide = exp(-max(h, 0.0) * 6.2) * smoothstep(-0.02, 0.025, h);

              /* Valori lineari (nessun ACES su questo quad): oro e azzurro restano saturi. */
              vec3 amber = vec3(1.0, 0.62, 0.24);
              vec3 azure = vec3(0.072, 0.39, 1.0);
              vec3 core = vec3(1.0, 0.905, 0.716);
              vec3 lineCol = mix(azure, amber, near);
              lineCol = mix(lineCol, core, pow(near, 4.0) * 0.9);
              vec3 arc = lineCol * line * along * 1.45;
              arc += mix(azure, amber, near * exp(-max(h, 0.0) * 34.0)) * air * along * 0.94;
              arc += azure * wide * along * 0.4 * (1.0 - 0.7 * near);

              /* Il Sole: nucleo e bagliore. */
              vec2 sun = vec2(sin(uSunAng), cos(uSunAng)) * R;
              vec2 d = rel - sun;
              arc += core * exp(-dot(d, d) * 2400.0) * 1.15;
              arc += amber * exp(-dot(d, d) * 110.0) * 0.75;
              col += arc * uDawn;

              /* Un solo streak anamorfico: orizzontale, oro al centro e azzurro verso le
                 punte, sfuma molto prima dei bordi dello schermo. */
              float reach = exp(-pow(abs(d.x) / min(0.42, uAspect * 0.24), 2.2));
              float blade = exp(-abs(d.y) * 230.0) * 0.8 + exp(-d.y * d.y * 1400.0) * 0.14;
              vec3 streakCol = mix(azure * 0.9, core, exp(-d.x * d.x * 38.0));
              col += streakCol * blade * reach * uStreak;
            }
            col = vec3(1.0) - exp(-col * 1.35);
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
          }
        `,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: AdditiveBlending,
      })
      const fxGeo = new BufferGeometry()
      fxGeo.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
      fxGeo.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2))
      fxGeo.setIndex([0, 1, 2, 0, 2, 3])
      const fxQuad = new Mesh(fxGeo, fxMaterial)
      fxQuad.frustumCulled = false
      fxScene.add(fxQuad)

      let layouts = getStates(window.innerWidth)
      const current = { ...layouts[0] }
      let initialized = false
      let centers = []
      let scrollMax = 1
      const sections = SECTION_IDS.map((id) => document.getElementById(id)).filter(Boolean)

      function measureSections() {
        const scrollTop = window.scrollY
        centers = sections.map((section) => {
          const rect = section.getBoundingClientRect()
          /* Le sezioni piu' alte dello schermo (Azione) prendono la loro posa gia' in cima. */
          return rect.top + scrollTop + Math.min(rect.height, window.innerHeight) / 2
        })
        scrollMax = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1)
      }

      function computeTarget() {
        /* Gate e film: posa camera Hero fissa, qualunque sia l'hash/scroll di partenza. */
        if (introPhaseRef.current !== 'done') return { ...layouts[0] }
        return sampleState(window.scrollY + window.innerHeight / 2, layouts, centers) ?? { ...layouts[0] }
      }

      /* Pixel ratio adattivo: 1.5× in gate/film/Hero (2K/4K), 1.25× in scroll,
         1.0× solo durante uno scroll molto rapido (poi torna a 1.25×). */
      let lastRatio = 0
      let fastScrollUntil = 0
      let scrollSampleY = window.scrollY
      function pickRatio() {
        if (introPhaseRef.current !== 'done') return 1.5
        if (window.scrollY < window.innerHeight * 0.8) return 1.5
        return performance.now() < fastScrollUntil ? 1 : 1.25
      }

      function resize() {
        const width = window.innerWidth
        const height = window.innerHeight
        const aspect = width / height
        const ratio = pickRatio()
        lastRatio = ratio
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ratio))
        renderer.setSize(width, height, false)
        const pixelRatio = renderer.getPixelRatio()
        dustUniforms.uPixelRatio.value = pixelRatio
        nearDustUniforms.uPixelRatio.value = pixelRatio
        skyStarUniforms.uPointScale.value = pixelRatio * Math.max(height / 900, 0.85)
        skyStarUniforms.uAspect.value = aspect
        skyUniforms.uAspect.value = aspect
        /* Altezza in pixel reali → radianti per pixel (2·tan 22.5° / altezza). */
        skyUniforms.uPx.value = 0.8284 / Math.max(height * pixelRatio, 600)
        camera.left = -aspect
        camera.right = aspect
        camera.top = 1
        camera.bottom = -1
        camera.updateProjectionMatrix()
        layouts = getStates(width)
        measureSections()
        if (!initialized) {
          const initial =
            introPhaseRef.current !== 'done'
              ? { ...layouts[0] }
              : sampleState(window.scrollY + window.innerHeight / 2, layouts, centers)
          if (initial) Object.assign(current, initial)
          initialized = true
        }
      }

      const clock = { last: performance.now(), elapsed: 0 }
      let rafId = 0
      let pointerX = 0
      let pointerY = 0
      let mouseX = 0
      let mouseY = 0
      /* Via Lattea: puntatore e scroll seguono con uno smorzamento più lento
         (rispetto a Terra e stelle) per un parallasse lontano e morbido. */
      let skyMouseX = 0
      let skyMouseY = 0
      let skyScroll = 0.5
      /* Livello separato dalla parallasse lenta: parte dallo scroll reale (prima
         partiva da 0.5 e la Hero restava attenuata per qualche secondo). */
      let skyLevelScroll = Math.min(Math.max(window.scrollY / Math.max(document.documentElement.scrollHeight - window.innerHeight, 1), 0), 1)
      let visible = !document.hidden
      let firstFrame = true
              /* Regia intro: film = dolly-in continuo verso la Hero mentre
         l'alba orbitale apre il lato giorno (gateMix 1 → 0). */
      let introPhaseState = introPhaseRef.current
      let filmStart = -1
      let filmClock = 0
      let gateMix = introPhaseState === 'done' ? 0 : 1
      /* Dolly push/pull orbitale continuo: 1.00 (Gate) → 1.11 (tensione 2.18s) → 0.76 (Hero 4.40s). */
      let dolly = introPhaseState === 'gate' ? 0 : 1
      let zoomCurrent = introPhaseState === 'done' ? 0.76 : 1
      let lastHorizonPct = -1
      let dawn = 0
      let sunAng = -0.62
      let streak = 0
      let nightHold = 0
      let dawnSpread = 0.1
      let tiltPush = 0
      const sunMix = new Vector3()
      const sunChapter = new Vector3()
      /* Regia luce per capitolo: avanzamento morbido 0..4 lungo LIGHT_STATES. */
      let lightProgress = 0
      let lightHaloMul = LIGHT_STATES[0].halo
      let lightRimMul = LIGHT_STATES[0].rim
      /* Sfasamento lento delle nuvole (in UV, zero render target). */
      let cloudDrift = 0
      /* Stelle cadenti: la prima dopo 6s, poi al massimo una ogni 15–20s. */
      let shootSlot = 0
      let nextShootAt = 6
      let warpLastY = window.scrollY
      let warp = 0

      function spawnMeteor(sx, sy, ex, ey) {
        const slot = shootPool[shootSlot % SHOOT_POOL]
        shootSlot += 1
        slot.sx = sx
        slot.sy = sy
        slot.ex = ex
        slot.ey = ey
        slot.dur = SHOOT_DUR_MIN_S + Math.random() * (SHOOT_DUR_MAX_S - SHOOT_DUR_MIN_S)
        slot.thick = 0.03 + Math.random() * 0.01
        slot.start = clock.elapsed
        slot.active = true
      }

      /* Clic sul cielo (sopra l'orizzonte, mai su controlli): una stella cadente lì. */
      function onSkyClick(event) {
        if (reducedMotion.matches || introPhaseRef.current === 'film') return
        if (isInteractiveTarget(event.target) || window.scrollY > window.innerHeight * 0.6) return
        if (event.clientY > window.innerHeight * 0.58) return
        const x = ((event.clientX / window.innerWidth) * 2 - 1) * camera.right
        const y = 1 - (event.clientY / window.innerHeight) * 2
        const way = x > 0 ? 1 : -1
        spawnMeteor(x - way * 0.3, y + 0.16, x + way * 0.34, y - 0.18)
        playStarfall((event.clientX / window.innerWidth) * 2 - 1)
      }
      window.addEventListener('click', onSkyClick)
      removeSkyClick = () => window.removeEventListener('click', onSkyClick)

      /* Drag-to-rotate orizzontale sulla Terra (Hero): orbita automatica + offset con
         damping e ritorno morbido a 0 al rilascio. Non blocca mai lo scroll verticale
         (nessun preventDefault) ed è spento con reduced-motion e su touch. */
      let earthSpin = earth.rotation.y
      let scrollTurn = 0
      let scrollDrift = 0
      let cloudSpin = clouds.rotation.y
      let dragAngle = 0
      let dragTarget = 0
      let dragMomentum = 0
      let dragging = false
      let dragLastX = 0
      let dragLastT = 0

      function isInteractiveTarget(target) {
        return (
          target instanceof Element &&
          Boolean(target.closest('a, button, input, label, select, textarea, [role="button"]'))
        )
      }

      function onPointerDown(event) {
        if (reducedMotion.matches || event.button !== 0 || event.pointerType === 'touch') return
        if (isInteractiveTarget(event.target)) return
        /* Solo nella Hero: sotto i capitoli la Terra non si trascina. */
        if (window.scrollY > window.innerHeight * 0.75) return
        dragging = true
        dragMomentum = 0
        dragLastX = event.clientX
        dragLastT = performance.now()
      }

      function onPointerUp() {
        dragging = false
      }

      function onPointerMove(event) {
        if (event.pointerType === 'touch') return
        /* Vicino alla navbar il parallasse è attenuato: cliccare IT/EN non muove la sfera. */
        const navFade = Math.min(Math.max((event.clientY - 56) / 150, 0), 1)
        const damp = 0.18 + 0.82 * navFade
        pointerX = ((event.clientX / window.innerWidth) * 2 - 1) * damp
        pointerY = ((event.clientY / window.innerHeight) * 2 - 1) * damp

        if (!dragging) return
        if (reducedMotion.matches) {
          dragging = false
          return
        }
        const now = performance.now()
        const dx = event.clientX - dragLastX
        const dt = Math.max((now - dragLastT) / 1000, 0.008)
        dragLastX = event.clientX
        dragLastT = now
        const step = dx * 0.0045
        dragTarget = Math.max(-1.6, Math.min(1.6, dragTarget + step))
        dragMomentum = Math.max(-1.8, Math.min(1.8, dragMomentum * 0.6 + (step / dt) * 0.4))
      }

      function onVisibilityChange() {
        visible = !document.hidden
        if (visible) clock.last = performance.now()
      }

      function frame(now) {
        rafId = requestAnimationFrame(frame)
        if (!visible) return

        /* Delta coerente e limitato: dopo un cambio tab o uno stallo non ci sono salti. */
        const delta = Math.min(Math.max((now - clock.last) / 1000, 0), MAX_FRAME_DELTA)
        clock.last = now
        clock.elapsed += delta
        const reduced = reducedMotion.matches

        /* Regia continua: l'alba raggiunge la Hero a 2.35s (Title Drop) e il dolly
           prosegue in ease-out fino a 3.6s sotto la Hero. Tra gate ↔ done i valori
           sono smorzati (mai salti): "Rivedi intro" torna alla posa eclissi senza
           mai spegnere o svuotare il canvas. */
        const phase = introPhaseRef.current
        if (phase !== introPhaseState) {
          introPhaseState = phase
          if (phase === 'film') {
            filmStart = now
            filmClock = 0
          } else if (phase === 'gate') {
            filmStart = -1
            filmClock = 0
          }
          /* Cambio fase: aggiorna il pixel ratio (1.5× intro/Hero ↔ 1.25× scroll). */
          resize()
        }
        if (phase === 'film' && filmStart < 0) {
          filmStart = now
          filmClock = 0
        }
        /* sunP = avanzamento del sole 0..1, exposureValue = esposizione ACES del frame. */
        let sunP = 1
        let exposureValue = 1
        let zoomTarget = 0.76
        let camRoll = 0
        let camPush = 1
        dawn = 0
        streak = 0
        nightHold = 0
        tiltPush = 0
        let liftY = null
        if (reduced) {
          gateMix = 0
          dolly = 1
          zoomCurrent = 0.76
        } else if (phase === 'film' || (phase === 'done' && filmStart >= 0)) {
          filmClock = Math.max(0, (now - filmStart) / 1000)
          const ms = filmClock * 1000
          /* Macchina: spinta monumentale fino al picco dell'alba, poi un'unica lunga
             decelerazione fino alla Hero. Il centro scende mentre il globo cresce,
             così l'orizzonte non sale e non rimbalza. */
          const push = smoother(ms / 2300)
          const settle = smoother((ms - 1900) / (FILM_MS - 100 - 1900))
          zoomTarget = 1 + 0.15 * push - 0.39 * settle
          liftY = (0.2 + 0.11 * current.r * push) * (1 - settle)
          zoomCurrent += (zoomTarget - zoomCurrent) * (1 - Math.exp(-delta * 9))
          dolly = smoother(ms / FILM_MS)
          /* Peso da 65mm: la macchina rolla di 2° e torna in bolla, spinge in avanti
             fino all'alba e si posa. A fine film tutto e' di nuovo neutro. */
          camRoll = 0.035 * smoother(ms / 750) * (1 - smoother((ms - 750) / 3350))
          camPush = 1 + 0.06 * smoother(ms / 2500) * (1 - smoother((ms - 2500) / 1700))
          tiltPush = Math.sin(Math.PI * smoother(ms / FILM_MS)) * 0.09
          /* Terminator sweep. */
          /* Fino al picco il Sole arriva dietro il pianeta; poi il giorno avanza
             piano fino alla fine del film, senza far "scattare" i continenti. */
          sunP = 0.5 * smoother((ms - 500) / 1600) + 0.5 * smoother((ms - 2000) / 2200)
          gateMix = 1 - smoother((ms - 2100) / 2100)
          nightHold = smoother((ms - 800) / 1300) * (1 - smoother((ms - 2200) / 1900))
          exposureValue =
            GATE_EXPOSURE +
            0.04 * push +
            0.36 * smoother((ms - 900) / 1100) -
            0.08 * smoother((ms - 2000) / 800) +
            0.06 * smoother((ms - 3000) / 1000)
          /* Il chiarore sale fino a 2.1s, poi si spegne PRIMA che il titolo sia a fuoco. */
          dawn =
            smoother((ms - 800) / 1300) *
            (1 - 0.76 * smoother((ms - 2200) / 650)) *
            (1 - smoother((ms - 2900) / 1150))
          /* Streak solo sul picco: a 2.7s (titolo) è già spento. */
          streak = smoother((ms - 1500) / 600) * (1 - smoother((ms - 2150) / 500))
          sunAng = -0.66 + 0.22 * smoother((ms - 900) / 2400)
          dawnSpread = 0.08 + 0.86 * smoother((ms - 900) / 1300)
        } else {
          /* Gate ↔ Hero (es. "Rivedi intro"): transizione morbida ~1s, zero stacco. */
          const gateTarget = phase === 'gate' ? 1 : 0
          const dollyTarget = phase === 'gate' ? 0 : 1
          const blend = 1 - Math.exp(-delta * 2.4)
          gateMix += (gateTarget - gateMix) * blend
          dolly += (dollyTarget - dolly) * blend
          zoomTarget = 1 - dolly * 0.24
          zoomCurrent += (zoomTarget - zoomCurrent) * (1 - Math.exp(-delta * 6))
          sunP = 1 - gateMix
          exposureValue = 1.0 - (1.0 - GATE_EXPOSURE) * gateMix
        }
        /* Nel film un respiro lievissimo, senza scosse. */
        const introZoom = zoomCurrent

        /* Scroll rapido: abbassa temporaneamente il pixel ratio a 1.0× e lo ripristina. */
        const scrollYNow = window.scrollY
        if (delta > 0) {
          const scrollSpeed = Math.abs(scrollYNow - scrollSampleY) / delta
          if (scrollSpeed > 1500) fastScrollUntil = now + 240
        }
        scrollSampleY = scrollYNow
        if (phase === 'done' && !reduced && pickRatio() !== lastRatio) resize()

        const target = computeTarget()
        /* Salto tra capitoli: la Terra converge più in fretta sul nuovo centro X/Y. */
        const jumping = Math.abs(target.cx - current.cx) > 0.12 || Math.abs(target.cy - current.cy) > 0.12
        const moveRate = reduced ? REDUCED_RATE : jumping ? MOVE_RATE * 2.1 : MOVE_RATE
        const moveSmooth = 1 - Math.exp(-delta * moveRate)
        for (const key of MOVE_KEYS) {
          current[key] += (target[key] - current[key]) * moveSmooth
        }

        const mouseSmooth = reduced ? 1 : 1 - Math.exp(-delta * MOUSE_RATE)
        mouseX += (pointerX - mouseX) * mouseSmooth
        mouseY += (pointerY - mouseY) * mouseSmooth

        /* Regia luce/camera per capitolo in base alla sezione al centro del viewport.
           Durante gate e film resta inchiodata alla luce della Hero. */
        let lightTarget = 0
        if (introPhaseRef.current === 'done' && centers.length >= 2) {
          const focus = window.scrollY + window.innerHeight / 2
          if (focus >= centers[centers.length - 1]) {
            lightTarget = LIGHT_COUNT
          } else if (focus > centers[0]) {
            for (let index = 0; index < centers.length - 1; index += 1) {
              if (focus < centers[index + 1]) {
                const span = centers[index + 1] - centers[index]
                const linear = span > 0 ? (focus - centers[index]) / span : 0
                lightTarget = index + linear * linear * (3 - 2 * linear)
                break
              }
            }
          }
        }
        lightProgress += (lightTarget - lightProgress) * moveSmooth
        const clampedLight = Math.max(0, Math.min(LIGHT_COUNT, lightProgress))
        const lightLow = Math.min(LIGHT_COUNT - 1, Math.floor(clampedLight))
        const lightFrac = clampedLight - lightLow
        const lightA = LIGHT_STATES[lightLow]
        const lightB = LIGHT_STATES[lightLow + 1]
        sunChapter.copy(lightA.dir).lerp(lightB.dir, lightFrac).normalize()
        const chapterDay = lightA.day + (lightB.day - lightA.day) * lightFrac
        const chapterNight = lightA.night + (lightB.night - lightA.night) * lightFrac
        const chapterHalo = lightA.halo + (lightB.halo - lightA.halo) * lightFrac
        const chapterRim = lightA.rim + (lightB.rim - lightA.rim) * lightFrac
        /* Alba 3D: il sole segue sunP (ease-in cubica fino a 2.18s, poi esplosione
           fino a 2.85s). Tra done ↔ gate accompagna gateMix senza scatti. */
        /* Il Sole gira attorno al pianeta: Gate → dietro (alba sul limbo) → luce del capitolo. */
        const back = 2 * sunP * (1 - sunP)
        sunVec
          .copy(SUN_GATE_DIR)
          .multiplyScalar((1 - sunP) * (1 - sunP))
          .add(sunMix.copy(SUN_DAWN_DIR).multiplyScalar(back))
          .add(sunMix.copy(sunChapter).multiplyScalar(sunP * sunP))
          .normalize()
        earthUniforms.uDayIntensity.value = chapterDay + (GATE_LIGHT.day - chapterDay) * gateMix
        earthUniforms.uNightIntensity.value = chapterNight + (GATE_LIGHT.night - chapterNight) * gateMix
        lightHaloMul = chapterHalo + (GATE_LIGHT.halo - chapterHalo) * gateMix
        lightRimMul = chapterRim + (GATE_LIGHT.rim - chapterRim) * gateMix

        /* Avanzamento dello scroll normalizzato (0 = inizio, 1 = fondo pagina).
           scrollMax è in cache, aggiornato da measureSections: zero layout read a frame. */
        const scrollTarget = Math.min(Math.max(window.scrollY / scrollMax, 0), 1)
        const skySmooth = reduced ? 1 : 1 - Math.exp(-delta * SKY_RATE)
        skyMouseX += (pointerX - skyMouseX) * skySmooth
        skyMouseY += (pointerY - skyMouseY) * skySmooth
        skyScroll += (scrollTarget - skyScroll) * skySmooth
        const levelRate = scrollTarget < skyLevelScroll ? SKY_LEVEL_RATE_UP : SKY_LEVEL_RATE_DOWN
        skyLevelScroll += (scrollTarget - skyLevelScroll) * (reduced ? 1 : 1 - Math.exp(-delta * levelRate))

        if (!reduced) {
          earthSpin += delta * EARTH_SPIN
          cloudSpin += delta * CLOUD_SPIN
          cloudDrift = (cloudDrift + delta * 0.0011) % 1
          cloudUniforms.uDrift.value = cloudDrift
          if (!dragging) {
            /* Inerzia del lancio + ritorno morbido all'orbita automatica. */
            dragTarget += dragMomentum * delta
            dragMomentum *= Math.exp(-delta * 3.2)
            dragTarget *= Math.exp(-delta * 1.4)
          }
          dragTarget = Math.max(-1.6, Math.min(1.6, dragTarget))
          dragAngle += (dragTarget - dragAngle) * (1 - Math.exp(-delta * 9))
          scrollTurn += (scrollTarget * 2.2 - scrollTurn) * (1 - Math.exp(-delta * 1.5))
          scrollDrift = Math.max(-0.05, Math.min(0.05, (scrollTarget - scrollTurn / 2.2) * 0.3))
          earth.rotation.y = earthSpin + dragAngle + scrollTurn
          clouds.rotation.y = cloudSpin + dragAngle * 1.08 + scrollTurn * 1.08
        } else {
          dragAngle = 0
          dragTarget = 0
          dragMomentum = 0
          earth.rotation.y = earthSpin
          clouds.rotation.y = cloudSpin
        }

        /* Parallasse molto leggero del fondale (mouse + scroll), con lerp morbido. */
        const skyScrollOffset = reduced ? 0 : skyScroll - 0.5
        const skyOffsetX = reduced ? 0 : skyMouseX * SKY_PARALLAX_X
        const skyOffsetY = reduced ? 0 : -skyMouseY * SKY_PARALLAX_Y + skyScrollOffset * SKY_SCROLL_SHIFT
        /* Angolo della fascia FISSO (SKY_ANGLE) + micro-rotazione mouse/scroll: la
           deriva nel tempo non ruota più la banda sullo schermo (prima dopo 2 minuti era
           inclinata di +41°). La volta ruota invece lungo la banda (uSpin 0.006 rad/s). */
        const skyRotZ = SKY_ANGLE + (reduced ? 0 : skyMouseX * SKY_MOUSE_ROT + skyScrollOffset * SKY_SCROLL_ROT)
        skyGroup.rotation.z = skyRotZ
        skyUniforms.uSkyRot.value = skyRotZ
        skyUniforms.uSpin.value = reduced
          ? 0
          : SKY_SPIN_AMP * Math.sin((clock.elapsed * SKY_SPIN) / SKY_SPIN_AMP) + dolly * 0.09
        /* Dissolvenza d'ingresso del panorama (0.4s circa), immediata con reduced-motion. */
        const skyReadyTarget = skyTexture ? 1 : 0
        skyUniforms.uReady.value += (skyReadyTarget - skyUniforms.uReady.value) * (reduced ? 1 : 1 - Math.exp(-delta * 2.5))
        /* Parallasse fluida in radianti (lon, lat): 0.10× della Terra. */
        skyUniforms.uPan.value.set(skyOffsetX * 2.4, skyOffsetY * 2.4)
        /* Le stelle hanno la stessa deriva lentissima e restano dietro la Terra; il loro
           spostamento di parallasse è per piano dentro lo shader (fini 0.25×, medie 0.45×). */
        starsTilt.rotation.z = skyRotZ
        starsTilt.position.set(0, 0, 0)
        starsTilt.rotation.x = reduced ? 0 : skyMouseY * SKY_TILT_X
        starsTilt.rotation.y = reduced ? 0 : -skyMouseX * SKY_TILT_Y
        /* Le stelle si allargano leggermente durante il dolly-in: profondità prospettica. */
        starsTilt.scale.setScalar(1 - gateMix * 0.05)

        const positionX = (current.cx * 2 - 1) * camera.right
        const positionY = 1 - current.cy * 2
        const idleY = reduced ? 0 : Math.sin(clock.elapsed * 0.4) * 0.012

        const parallaxScale = 0.6
        const earthParallax = reduced ? 0 : gateMix * 0.02
        const parallaxX = reduced ? 0 : mouseX * (EARTH_MOUSE_PARALLAX_X + earthParallax)
        const parallaxY = reduced ? 0 : -mouseY * (EARTH_MOUSE_PARALLAX_Y + earthParallax * 0.8)
        skyStarUniforms.uParallax.value.set(
          reduced ? 0 : (skyMouseX * (EARTH_MOUSE_PARALLAX_X + earthParallax) + skyScrollOffset * 0.008) * parallaxScale,
          reduced ? 0 : (-skyMouseY * (EARTH_MOUSE_PARALLAX_Y + earthParallax * 0.8) - skyScrollOffset * 0.005) * parallaxScale,
        )
        /* Stelle cadenti (pool di 2): solo in pagina dopo l'intro, mai in Gate/Film
           o con reduced-motion. Start ed end strettamente dentro lo schermo, nella
           fascia alta laterale: sotto la navbar e fuori dal blocco No Reset. */
        if (!reduced && phase !== 'film') {
          if (clock.elapsed >= nextShootAt) {
            nextShootAt = clock.elapsed + SHOOT_MIN_S + Math.random() * (SHOOT_MAX_S - SHOOT_MIN_S)
            const shootRight = Math.max(camera.right, 0.4)
            /* Solo in alto a sinistra, verso l'esterno: mai sul titolo né sul nucleo
               luminoso della Via Lattea (in alto a destra). */
            const side = -1
            const sx = side * (0.2 + Math.random() * 0.22) * shootRight
            const sy = 0.56 + Math.random() * 0.26
            const travel = Math.min(0.55 + Math.random() * 0.25, shootRight * 0.55)
            const angle = 0.38 + Math.random() * 0.2
            spawnMeteor(sx, sy, sx + side * travel * Math.cos(angle), sy - travel * Math.sin(angle))
          }
          for (const slot of shootPool) {
            if (!slot.active) {
              slot.mesh.visible = false
              continue
            }
            const p = (clock.elapsed - slot.start) / slot.dur
            if (p >= 1) {
              slot.active = false
              slot.mesh.visible = false
              continue
            }
            const dx = slot.ex - slot.sx
            const dy = slot.ey - slot.sy
            const seg = Math.hypot(dx, dy) || 1
            /* La scia cresce dal punto di partenza: niente code fuori schermo. */
            const length = Math.max(0.03, Math.min(seg * 0.75, seg * p + 0.02))
            const dirX = dx / seg
            const dirY = dy / seg
            const headX = slot.sx + dx * p
            const headY = slot.sy + dy * p
            slot.mesh.position.set(headX - dirX * length * 0.5, headY - dirY * length * 0.5, -8)
            slot.mesh.rotation.z = Math.atan2(dy, dx)
            slot.mesh.scale.set(length, slot.thick, 1)
            slot.uniforms.uFade.value = Math.min(1, p * 7) * Math.min(1, (1 - p) * 2.6)
            slot.uniforms.uRatio.value = length / slot.thick
            slot.mesh.visible = true
          }
        } else {
          nextShootAt = Math.max(nextShootAt, clock.elapsed + SHOOT_MIN_S)
          for (const slot of shootPool) {
            slot.active = false
            slot.mesh.visible = false
          }
        }

        assembly.position.set(
          positionX + parallaxX,
          positionY + idleY + parallaxY + scrollDrift - (liftY ?? gateMix * 0.2),
          0,
        )
        assembly.scale.setScalar(current.r * introZoom)
        assembly.rotation.x = reduced ? 0 : mouseY * 0.11 + tiltPush
        assembly.rotation.y = reduced ? 0 : -mouseX * 0.14

        /* Orizzonte terrestre in % viewport: scia orbitale, onda d'urto e boom restano
           ancorati ESATTAMENTE alla curva della Terra durante tutto il dolly. */
        const horizonPct = Math.max(18, Math.min(94, ((1 - (assembly.position.y + current.r * introZoom)) / 2) * 100))
        if (Math.abs(horizonPct - lastHorizonPct) > 0.04) {
          lastHorizonPct = horizonPct
          document.documentElement.style.setProperty('--horizon-y', `${horizonPct.toFixed(2)}%`)
        }
        /* Esposizione dal timeline dell'alba: 0.62 Gate → 0.80 carica → 1.06 picco ESATTO
           a 2.200s → 1.00; nel resto del sito resta 1.00. */
        renderer.toneMappingExposure = exposureValue
        earthUniforms.uGate.value = gateMix
        earthUniforms.uDawn.value = nightHold
        cloudUniforms.uGate.value = gateMix
        rimUniforms.uGate.value = gateMix
        haloUniforms.uGate.value = gateMix
        rimUniforms.uDawn.value = dawn
        haloUniforms.uDawn.value = dawn
        /* Via Lattea (0.90 Hero, 0.30 scroll #tech–#azione, 0.82 Gate): nero
           dominante. Solo attenuazioni (pre-BOOM e respiro 1 → 0.98): nessun boost che
           accenda bordi o righe durante il flare. */
        const skyScrollBlend = Math.min(1, Math.max(0, (skyLevelScroll - 0.02) / 0.10))
        const skyChapterLevel = SKY_HERO_LEVEL + (SKY_SCROLL_LEVEL - SKY_HERO_LEVEL) * skyScrollBlend
        const nebulaBreath = reduced
          ? 1
          : 1 - (0.5 + 0.5 * Math.sin(clock.elapsed * Math.PI * 2 * SKY_BREATH_HZ)) * SKY_BREATH_AMP
        skyUniforms.uOpacity.value =
          (skyChapterLevel + (SKY_GATE_LEVEL - skyChapterLevel) * gateMix) * nebulaBreath
        skyUniforms.uCenterDim.value = (1 - gateMix) * Math.max(0, 1 - skyLevelScroll * 2.2)
        skyUniforms.uTime.value = reduced ? 0 : clock.elapsed
        if (skyTexture) skyUniforms.uReveal.value = reduced ? 1 : Math.min(1, skyUniforms.uReveal.value + delta / 3.2)
        earthUniforms.uTime.value = reduced ? 0 : clock.elapsed
        skyStarUniforms.uDim.value = (SKY_STAR_PAGE + (SKY_STAR_GATE - SKY_STAR_PAGE) * gateMix)
        skyStarUniforms.uTime.value = reduced ? 0 : clock.elapsed
        const scrollSpeed = delta > 0 ? Math.abs(window.scrollY - warpLastY) / delta : 0
        warpLastY = window.scrollY
        const warpTarget = reduced || introPhaseRef.current !== 'done' ? 0 : Math.min(1, scrollSpeed / 3200)
        warp += (warpTarget - warp) * (1 - Math.exp(-delta * (warpTarget > warp ? 10 : 4.5)))
        skyStarUniforms.uWarp.value = warp
        /* Nuvole: leggerissimo offset di parallasse sul piano della sfera. */
        clouds.position.x = reduced ? 0 : mouseX * 0.008
        clouds.position.y = reduced ? 0 : -mouseY * 0.006

        /* Pulviscolo 3D: deriva a corrente curva + parallasse marcata per profondità
           (piano vicino 0.6–3.2×), spento con reduced-motion. */
        dustUniforms.uTime.value = reduced ? 0 : clock.elapsed
        dustUniforms.uParallax.value.set(
          reduced ? 0 : skyMouseX * 0.12 + skyScrollOffset * 0.03,
          reduced ? 0 : -skyMouseY * 0.09 - skyScrollOffset * 0.04,
        )
        dustGroup.position.set(0, 0, 0)
        dustGroup.scale.setScalar(1)
        dustGroup.rotation.x = 0
        dustGroup.rotation.y = 0
        dustGroup.rotation.z = reduced ? 0.35 : 0.35 + clock.elapsed * 0.0045

        /* Alone atmosferico a due livelli, più fine, con respiro lentissimo (±4%) e
           regia per capitolo (più contenuto dove la luce è più intensa). */
        const haloBreath = reduced ? 1 : 1 + Math.sin(clock.elapsed * 0.5) * 0.04
        haloUniforms.uIntensity.value = current.halo * (0.56 + 0.06 * gateMix) * haloBreath * lightHaloMul
        haloUniforms.uPower.value = current.haloPower * (1.18 - 0.32 * gateMix)
        /* All'alba il bordo 3D arretra: la luce la disegna l'arco, senza fascia bianca. */
        rimUniforms.uIntensity.value = current.rim * 0.8 * lightRimMul

        /* Polvere bokeh vicina: 64 granelli morbidi in parallasse Z, illuminati al BOOM (2.200s). */
        const nearZoom = 1 + (reduced ? 0 : (1 - gateMix) * 0.18)
        const nearAspect = Math.max(camera.right / 1.77, 1)
        nearDustGroup.scale.set(nearAspect * nearZoom, nearZoom, 1)
        nearDustGroup.position.x = reduced ? 0 : -mouseX * 0.16 + Math.sin(clock.elapsed * 0.11) * 0.03
        nearDustGroup.position.y = reduced ? 0 : mouseY * 0.11 + Math.cos(clock.elapsed * 0.09) * 0.025
        nearDustGroup.rotation.z = reduced ? 0 : clock.elapsed * 0.006

        camera.position.set(
          phase === 'gate' && !reduced ? Math.sin(clock.elapsed * 0.11) * 0.02 : 0,
          phase === 'gate' && !reduced ? Math.sin(clock.elapsed * 0.08 + 1.1) * 0.012 : 0,
          5 - dolly * 0.85,
        )
        camera.lookAt(0, 0, 0)
        camera.rotateZ(camRoll)
        if (camera.zoom !== camPush) {
          camera.zoom = camPush
          camera.updateProjectionMatrix()
        }

        nearDustMaterial.uniforms.uOpacity.value = 0.55

        fxUniforms.uDawn.value = reduced ? 0 : dawn
        fxUniforms.uStreak.value = reduced ? 0 : streak
        /* L'arco e' disegnato in coordinate schermo: segue roll e push della camera. */
        fxUniforms.uSunAng.value = sunAng + camRoll
        fxUniforms.uSpread.value = dawnSpread
        fxUniforms.uAspect.value = Math.max(camera.right, 0.001)
        const rollCos = Math.cos(camRoll)
        const rollSin = Math.sin(camRoll)
        const screenX = (assembly.position.x * rollCos + assembly.position.y * rollSin) * camPush
        const screenY = (assembly.position.y * rollCos - assembly.position.x * rollSin) * camPush
        fxUniforms.uEarthCenter.value.set(
          0.5 + screenX / (2 * Math.max(camera.right, 0.001)),
          0.5 + screenY / 2,
          (current.r * introZoom * camPush) / 2,
        )

        /* La Terra resta sempre nitida: nessun render target, nessuna mipmap.
           Due pass additive sullo stesso canvas: scena 3D + quad FX (scia/flash/nebbia). */
        renderer.render(scene, camera)
        renderer.autoClear = false
        renderer.render(fxScene, fxCamera)
        renderer.autoClear = true

        if (firstFrame) {
          firstFrame = false
          canvas.classList.add('is-ready')
        }
      }

      const observer = new ResizeObserver(measureSections)
      observer.observe(document.body)
      window.addEventListener('resize', resize)
      window.addEventListener('pointerdown', onPointerDown, { passive: true })
      window.addEventListener('pointermove', onPointerMove, { passive: true })
      window.addEventListener('pointerup', onPointerUp, { passive: true })
      window.addEventListener('pointercancel', onPointerUp, { passive: true })
      document.addEventListener('visibilitychange', onVisibilityChange)

      const refreshMeasurements = () => {
        if (!disposed) measureSections()
      }
      if (document.fonts) {
        document.fonts.ready.then(refreshMeasurements, refreshMeasurements)
      }

      resize()
      rafId = requestAnimationFrame(frame)

      cleanup = () => {
        cancelAnimationFrame(rafId)
        removeSkyClick()
        heroStarGeometry.dispose()
        observer.disconnect()
        window.removeEventListener('resize', resize)
        window.removeEventListener('pointerdown', onPointerDown)
        window.removeEventListener('pointermove', onPointerMove)
        window.removeEventListener('pointerup', onPointerUp)
        window.removeEventListener('pointercancel', onPointerUp)
        document.removeEventListener('visibilitychange', onVisibilityChange)
        starGeometry.dispose()
        starMaterial.dispose()
        skyGeometry.dispose()
        skyMaterial.dispose()
        if (skyTexture) skyTexture.dispose()
        meteorGeometry.dispose()
        shootPool.forEach((slot) => slot.material.dispose())
        dustGeometry.dispose()
        dustMaterial.dispose()
        nearDustGeometry.dispose()
        nearDustMaterial.dispose()
        fxGeo.dispose()
        fxMaterial.dispose()
        document.documentElement.style.removeProperty('--horizon-y')
        rimGeometry.dispose()
        rimMaterial.dispose()
        haloGeometry.dispose()
        haloMaterial.dispose()
        cloudGeometry.dispose()
        cloudMaterial.dispose()
        earthGeometry.dispose()
        earthMaterial.dispose()
        Object.values(textures).forEach((texture) => texture.dispose())
        renderer.dispose()
        renderer.forceContextLoss()
        canvas.remove()
      }
    }

    boot()

    return () => {
      disposed = true
      if (cleanup) cleanup()
      else canvas.remove()
    }
  }, [])

  return (
    <div className="space" aria-hidden="true">
      <div ref={containerRef} className="earth-bg" />
      <div className="space__veil" />
      <div className="space__grain" />
      <div className="space__vignette" />
    </div>
  )
}
