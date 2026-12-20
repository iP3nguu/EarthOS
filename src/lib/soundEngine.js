/* Sound design: una sola musica (public/audio/intro-theme.mp3) piu' sintesi Web Audio
   per il film d'ingresso e i suoni UI.
   - Catena master: gain → DynamicsCompressorNode anti-clipping → uscita, con riverbero
     convoluzionale morbido (3.6s). Mute/Unmute globale fluido (setTargetAtTime).
   - Gate: il tema suona gia', piano e ovattato (se il browser blocca l'autoplay parte al
     primo gesto). Al click su "Avvia esperienza" si apre senza ripartire; si abbassa sotto
     il colpo dell'alba e risale quando arriva il titolo. */

const STORAGE_KEY = 'earthos_sound'
const MASTER_ON = 0.42
const REVERB_SECONDS = 3.6

const AUDIO_CONFIG = {
  /* intro-theme.mp3: 156.528s. I primi 25s sono accordi isolati che si spengono (la musica
     spariva sotto il titolo): si parte e si ricomincia dal primo accordo pieno, a 25.3s.
     La musica finisce a ~150.4s, poi solo coda con due click (~154.0s e ~155.5s): il loop
     si chiude prima e il giunto e' un crossfade di 3s. */
  themeGain: 0.42,
  /* Tappeto di lettura: da 2.5s dopo il titolo, in Hero e capitoli. */
  bedGain: 0.15,
  bedAt: 5.55,
  bedFade: 3.0,
  themeFadeIn: 0.8,
  themeLoopStart: 25.3,
  themeLoopEnd: 150.4,
  themeTailCut: 2.5,
  themeCrossfade: 3.0,
  /* Gate: stesso tema, basso e ovattato. */
  gateGain: 0.06,
  gateHz: 450,
  gateFadeIn: 1.2,
  /* Ducking sotto sub-drop + braam (secondi dal click). themeDuckRelease coincide con
     INTRO_REVEAL_MS di IntroLoader: li' entra "No Reset / per la Terra". */
  themeDuckGain: 0.56, // -5 dB
  themeDuckStart: 1.85,
  themeDuckRelease: 3.05,
  themeDuckEnd: 4.25,
  themeOpenHz: 18000,
  themeDuckHz: 1500,
  /* Colonna del film: silenzio sospeso, riser grave, colpo all'alba (sub-drop + braam)
     e coda di sala. Solo oscillatori filtrati: nessun rumore bianco. */
  introSilence: 0.25,
  introHitAt: 2.1,
  introRiserGain: 0.42,
  introSubDrop: 0.85,
  introBraam: 0.5,
  introSparkGain: 0.006,
  chapterWhooshGain: 0.16,
  chapterWhooshTail: 0.65,
  /* quiz-sting.mp3: 5.564s, gain 0.42 sul punteggio finale; il tema scende a ×0.2. */
  quizStingGain: 0.42,
  quizDuckFactor: 0.4,
  quizDuckIn: 0.25,
  quizDuckHold: 4.0,
  quizDuckOut: 1.2,
  /* Quiz aperto: 0.15 × 0.6 = 0.09, filtro a 1800 Hz. */
  quizModalDuck: 0.6,
  quizModalHz: 1800,
  /* Micro-suoni UI (zero click.mp3). */
  navGain: 0.1,
  navCooldownMs: 95,
  whooshCooldownMs: 140,
  toggleGain: 0.09,
  uiGain: 0.18,
  uiCooldownMs: 120,
  sliderGain: 0.06,
  sliderCooldownMs: 90,
  /* File reali in public/audio/. */
  files: {
    theme: '/audio/intro-theme.mp3',
    quizSting: '/audio/quiz-sting.mp3',
  },
}

const rawPromises = new Map()
const bufferPromises = new Map()
const bufferReady = {}
let rawPreloaded = false

let ctx = null
let master = null
let limiter = null
let reverbIn = null
let theme = null
/* true finche' siamo sul Gate: il tema va al volume basso e filtrato. */
let gateMode = false
let quizModalOpen = false
let cinemaClockStart = -1
let lastNavTick = -1000
let lastSliderTick = -1000
let lastUiPress = -1000
let lastWhoosh = -1000
let lastQuizHover = -1000
let navVoiceIndex = 0
let enabled = true
let unlocked = false
let noiseCache = null
let introAudioFired = false
const listeners = new Set()
const stateListeners = new Set()

function writeStored(value) {
  try {
    window.localStorage.setItem(STORAGE_KEY, value ? '1' : '0')
  } catch {
    /* storage non disponibile: lo stato resta in memoria */
  }
}

function emit() {
  for (const listener of listeners) listener(enabled)
}

function emitAudioState() {
  const running = Boolean(ctx && ctx.state === 'running')
  for (const listener of stateListeners) listener(running)
}

/* Riverbero convoluzionale sintetico: rumore stereo con decadenza morbida (3.6s). */
function makeImpulse(audio, seconds) {
  const rate = audio.sampleRate
  const length = Math.floor(rate * seconds)
  const buffer = audio.createBuffer(2, length, rate)
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel)
    for (let i = 0; i < length; i += 1) {
      const t = i / length
      const decay = Math.pow(1 - t, 2.4) * Math.exp(-t * 2.2)
      const early = i < rate * 0.07 ? 1 : 0.74
      data[i] = (Math.random() * 2 - 1) * decay * early
    }
  }
  return buffer
}

function ensureContext() {
  if (ctx) return ctx
  const AudioCtor = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
  if (!AudioCtor) return null
  try {
    ctx = new AudioCtor()
  } catch {
    return null
  }
  ctx.onstatechange = () => emitAudioState()
  master = ctx.createGain()
  master.gain.value = 0

  /* Compressore master anti-clipping. */
  limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -16
  limiter.knee.value = 18
  limiter.ratio.value = 9
  limiter.attack.value = 0.004
  limiter.release.value = 0.28
  master.connect(limiter)
  limiter.connect(ctx.destination)

  /* Bus riverbero: ingresso → convolver → wet → limiter. */
  const convolver = ctx.createConvolver()
  convolver.buffer = makeImpulse(ctx, REVERB_SECONDS)
  const wet = ctx.createGain()
  wet.gain.value = 0.34
  reverbIn = ctx.createGain()
  reverbIn.gain.value = 1
  reverbIn.connect(convolver).connect(wet).connect(limiter)
  preloadRaw()
  preloadBuffers()
  return ctx
}

/* ---------- File reali da public/audio/ ---------- */
function preloadRaw() {
  if (rawPreloaded || typeof window === 'undefined') return
  rawPreloaded = true
  Object.keys(AUDIO_CONFIG.files).forEach((key) => {
    const path = AUDIO_CONFIG.files[key]
    const promise = fetch(path)
      .then((response) => (response.ok ? response.arrayBuffer() : null))
      .catch(() => null)
    rawPromises.set(key, promise)
  })
}

/* La decodifica usa un contesto offline: non serve un gesto e il browser non avvisa. */
let decoder = null
function getDecoder() {
  if (decoder) return decoder
  const Offline = typeof window !== 'undefined' && (window.OfflineAudioContext || window.webkitOfflineAudioContext)
  decoder = Offline ? new Offline(2, 1, 48000) : ctx
  return decoder
}

function decodeKey(key) {
  if (!getDecoder()) return Promise.resolve(null)
  if (bufferPromises.has(key)) return bufferPromises.get(key)
  if (!rawPromises.has(key)) {
    const path = AUDIO_CONFIG.files[key]
    rawPromises.set(
      key,
      fetch(path)
        .then((response) => (response.ok ? response.arrayBuffer() : null))
        .catch(() => null),
    )
  }
  const promise = rawPromises
    .get(key)
    .then((raw) => {
      if (!raw) return null
      return getDecoder()
        .decodeAudioData(raw.slice(0))
        .then((buffer) => {
          bufferReady[key] = buffer
          return buffer
        })
        .catch(() => null)
    })
    .catch(() => null)
  bufferPromises.set(key, promise)
  return promise
}

function preloadBuffers() {
  return Promise.all(Object.keys(AUDIO_CONFIG.files).map((key) => decodeKey(key)))
}

function sendReverb(node, amount) {
  if (!ctx || !reverbIn || amount <= 0) return
  const send = ctx.createGain()
  send.gain.value = amount
  node.connect(send).connect(reverbIn)
}

function makeFadeCurve(up) {
  const points = 64
  const curve = new Float32Array(points)
  for (let i = 0; i < points; i += 1) {
    const p = i / (points - 1)
    curve[i] = up ? Math.sin((p * Math.PI) / 2) : Math.cos((p * Math.PI) / 2)
  }
  return curve
}

function makePanner(value) {
  if (ctx && typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner()
    panner.pan.value = value
    return panner
  }
  return ctx.createGain()
}

/* Rumore rosa (approssimazione di Paul Kellet). */
function getNoiseBuffer(seconds = 2) {
  if (!ctx) return null
  if (noiseCache && noiseCache.duration >= seconds) return noiseCache
  const length = Math.floor(ctx.sampleRate * seconds)
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  let b0 = 0
  let b1 = 0
  let b2 = 0
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1
    b0 = 0.99765 * b0 + white * 0.099046
    b1 = 0.963 * b1 + white * 0.2965164
    b2 = 0.57 * b2 + white * 1.0526913
    data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.2
  }
  noiseCache = buffer
  return buffer
}

/* Sorgente a doppio loop con crossfade equal-power: una voce parte prima che
   la precedente finisca (mai pause né click al giunto). */
function createDoubleLoop(buffer, { loopStart, loopEnd, crossfade, destination, busGain }) {
  const span = loopEnd - loopStart
  const xfade = Math.min(crossfade, span * 0.45)
  const bus = ctx.createGain()
  bus.gain.value = busGain
  bus.connect(destination)
  const voices = new Set()
  const fadeIn = makeFadeCurve(true)
  const fadeOut = makeFadeCurve(false)
  const spawn = (at, first) => {
    const src = ctx.createBufferSource()
    src.buffer = buffer
    const voice = ctx.createGain()
    src.connect(voice).connect(bus)
    const outAt = at + span - xfade
    if (first) {
      voice.gain.setValueAtTime(0.0001, at)
      voice.gain.linearRampToValueAtTime(1, at + 0.03)
    } else {
      voice.gain.setValueCurveAtTime(fadeIn, at, xfade)
    }
    voice.gain.setValueCurveAtTime(fadeOut, outAt, xfade)
    src.start(at, loopStart, span)
    voices.add(src)
    src.onended = () => {
      voices.delete(src)
      src.disconnect()
      voice.disconnect()
    }
  }
  const startAt = ctx.currentTime + 0.04
  spawn(startAt, true)
  const state = { bus, span, xfade, nextAt: startAt + span - xfade, timer: 0 }
  const pump = () => {
    if (!ctx) return
    let guard = 0
    /* Anticipo ben oltre l'intervallo del timer: la voce successiva non arriva mai tardi. */
    while (state.nextAt < ctx.currentTime + 12 && guard < 3) {
      const at = Math.max(state.nextAt, ctx.currentTime + 0.05)
      spawn(at, false)
      state.nextAt = at + span - xfade
      guard += 1
    }
  }
  pump()
  state.timer = window.setInterval(pump, 4000)
  state.stop = (fade) => {
    window.clearInterval(state.timer)
    const now = ctx.currentTime
    bus.gain.cancelScheduledValues(now)
    bus.gain.setValueAtTime(bus.gain.value, now)
    bus.gain.linearRampToValueAtTime(0.0001, now + fade)
    voices.forEach((src) => src.stop(now + fade + 0.05))
  }
  return state
}

/* ---------- TEMA: l'unica musica del sito, un solo nodo ---------- */
function startTheme() {
  if (!ctx || theme || !enabled) return
  const buffer = bufferReady.theme
  if (!buffer) return
  const cfg = AUDIO_CONFIG
  const tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.frequency.value = gateMode ? cfg.gateHz : quizModalOpen ? cfg.quizModalHz : cfg.themeOpenHz
  tone.Q.value = 0.2
  tone.connect(master)
  /* duck = colpo dell'alba; modal = Quiz aperto. Il bus del loop tiene livello e fade-in. */
  const duck = ctx.createGain()
  duck.connect(tone)
  const modal = ctx.createGain()
  modal.gain.value = quizModalOpen ? cfg.quizModalDuck : 1
  modal.connect(duck)
  const end = Math.min(cfg.themeLoopEnd, buffer.duration - cfg.themeTailCut)
  const loop = createDoubleLoop(buffer, {
    /* Se la traccia viene cambiata con una piu' corta, riparte dall'inizio. */
    loopStart: end - cfg.themeLoopStart > 20 ? cfg.themeLoopStart : 0,
    loopEnd: end,
    crossfade: cfg.themeCrossfade,
    destination: modal,
    busGain: 0.0001,
  })
  const now = ctx.currentTime
  /* Durante il film parte pieno; fuori dal film (badge, toggle) parte gia' a tappeto. */
  const inFilm = !gateMode && cinemaClockStart >= 0 && now < cinemaClockStart + cfg.bedAt
  loop.bus.gain.setValueAtTime(0.0001, now)
  loop.bus.gain.linearRampToValueAtTime(
    gateMode ? cfg.gateGain : inFilm ? cfg.themeGain : cfg.bedGain,
    now + (gateMode ? cfg.gateFadeIn : cfg.themeFadeIn),
  )
  theme = { ...loop, modal, duck, tone }
  if (inFilm) {
    scheduleThemeDuck(cinemaClockStart)
    scheduleBed(cinemaClockStart)
  }
}

/* Porta il tema gia' in riproduzione a un altro volume e filtro, senza riavviarlo. */
function rampTheme(level, seconds) {
  if (!ctx || !theme) return
  const now = ctx.currentTime
  const g = theme.bus.gain
  const from = g.value
  g.cancelScheduledValues(now)
  g.setValueAtTime(Math.max(from, 0.0001), now)
  g.linearRampToValueAtTime(level, now + seconds)
}

function rampTone(hz, seconds) {
  if (!ctx || !theme) return
  const now = ctx.currentTime
  const f = theme.tone.frequency
  const from = f.value
  f.cancelScheduledValues(now)
  f.setValueAtTime(from, now)
  f.exponentialRampToValueAtTime(hz, now + seconds)
}

/* Dopo il titolo la musica scende con calma a tappeto di lettura. */
function scheduleBed(t0) {
  if (!ctx || !theme) return
  const cfg = AUDIO_CONFIG
  const at = Math.max(t0 + cfg.bedAt, ctx.currentTime + cfg.themeFadeIn)
  theme.bus.gain.setValueAtTime(cfg.themeGain, at)
  theme.bus.gain.linearRampToValueAtTime(cfg.bedGain, at + cfg.bedFade)
}

function stopTheme(fade = 0.4) {
  if (!ctx || !theme) return
  theme.stop(fade)
  theme = null
}

function startThemeWhenReady() {
  preloadBuffers().then(() => startTheme())
}

/* Tempi assoluti dal click: se la decodifica finisce dopo, gli eventi gia' passati
   portano subito i nodi al valore giusto. */
function scheduleThemeDuck(t0) {
  if (!ctx || !theme) return
  const cfg = AUDIO_CONFIG
  ;[
    [theme.duck.gain, 1, cfg.themeDuckGain],
    [theme.tone.frequency, cfg.themeOpenHz, cfg.themeDuckHz],
  ].forEach(([param, open, ducked]) => {
    /* Dal valore attuale (sul Gate il filtro e' chiuso) si apre dolcemente. */
    const from = param.value
    param.cancelScheduledValues(0)
    param.setValueAtTime(from, t0)
    param.exponentialRampToValueAtTime(open, t0 + cfg.themeFadeIn)
    param.setValueAtTime(open, t0 + cfg.themeDuckStart)
    param.exponentialRampToValueAtTime(ducked, t0 + cfg.introHitAt)
    param.setValueAtTime(ducked, t0 + cfg.themeDuckRelease)
    param.exponentialRampToValueAtTime(open, t0 + cfg.themeDuckEnd)
  })
}

/* Quiz aperto: la musica scende e si ovatta per lasciare la concentrazione, poi risale.
   Se il tema non e' ancora partito, vale alla sua creazione. */
export function setQuizModalOpen(open) {
  const next = Boolean(open)
  if (next === quizModalOpen) return
  quizModalOpen = next
  if (!ctx || !theme) return
  const cfg = AUDIO_CONFIG
  const now = ctx.currentTime
  const g = theme.modal.gain
  g.cancelScheduledValues(now)
  g.setValueAtTime(g.value, now)
  g.linearRampToValueAtTime(next ? cfg.quizModalDuck : 1, now + 0.7)
  rampTone(next ? cfg.quizModalHz : cfg.themeOpenHz, 0.7)
}

function openMaster() {
  if (!ctx || !master) return
  const now = ctx.currentTime
  master.gain.cancelScheduledValues(now)
  master.gain.setValueAtTime(master.gain.value, now)
  /* Apertura rapida: il fade-in udibile e' quello del tema (0.8s). */
  master.gain.setTargetAtTime(MASTER_ON, now, 0.15)
}

/* Al mount: scarica e decodifica i file, senza creare l'AudioContext.
   startMuted (reduced-motion, niente Gate): l'audio resta spento finché non lo accende
   l'utente dal toggle. */
export function prepareAudio({ startMuted = false } = {}) {
  if (startMuted) {
    enabled = false
    emit()
  }
  preloadRaw()
  preloadBuffers()
}

/* WAV muto di pochi campioni: play() riesce solo se il browser consente l'autoplay,
   altrimenti rifiuta con NotAllowedError (catturato, zero avvisi in console). */
function makeSilentWav() {
  const samples = 800
  const bytes = new Uint8Array(44 + samples)
  const view = new DataView(bytes.buffer)
  const text = (at, value) => [...value].forEach((char, i) => view.setUint8(at + i, char.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, 36 + samples, true)
  text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, 8000, true)
  view.setUint32(28, 8000, true)
  view.setUint16(32, 1, true)
  view.setUint16(34, 8, true)
  text(36, 'data')
  view.setUint32(40, samples, true)
  bytes.fill(128, 44)
  /* Data URL: niente da revocare, quindi nessun errore di rete in console. */
  return `data:audio/wav;base64,${btoa(String.fromCharCode(...bytes))}`
}

function canAutoplay() {
  if (navigator.userActivation && navigator.userActivation.hasBeenActive) return Promise.resolve(true)
  const probe = new Audio(makeSilentWav())
  return probe
    .play()
    .then(() => true)
    .catch(() => false)
    .finally(() => probe.pause())
}

/* Gate (al mount e su "Rivedi intro"): tema basso e filtrato. */
export function startGateAudio() {
  if (!enabled) return
  gateMode = true
  cinemaClockStart = -1
  if (theme) {
    const cfg = AUDIO_CONFIG
    theme.duck.gain.cancelScheduledValues(0)
    theme.duck.gain.value = 1
    rampTheme(cfg.gateGain, cfg.gateFadeIn)
    rampTone(cfg.gateHz, cfg.gateFadeIn)
    return
  }
  canAutoplay().then((allowed) => {
    /* Nel frattempo si puo' essere gia' usciti dal Gate o aver scelto il silenzio. */
    if (!allowed || !gateMode || !enabled) return
    if (openAudio(true)) startThemeWhenReady()
  })
}

/* "Entra senza audio": la musica sfuma subito e non riparte finche' non la si riaccende. */
export function silenceGate() {
  gateMode = false
  stopTheme(0.25)
  setSoundEnabled(false)
}

/* ---------- One-shot e impatto Hollywood ---------- */
function playSample(
  key,
  {
    gain = 0.5,
    rate = 1,
    at = 0,
    offset = 0,
    reverb = 0,
    duration = 0,
    tailFade = 0,
    fadeIn = 0,
    highpassHz = 0,
  } = {},
) {
  if (!ctx || !bufferReady[key]) return false
  const buffer = bufferReady[key]
  const when = ctx.currentTime + at
  const src = ctx.createBufferSource()
  src.buffer = buffer
  src.playbackRate.value = rate
  const level = ctx.createGain()
  if (fadeIn > 0) {
    /* Micro fade-in per evitare click sul taglio dell'offset. */
    level.gain.setValueAtTime(0.0001, when)
    level.gain.linearRampToValueAtTime(gain, when + fadeIn)
  } else {
    level.gain.value = gain
  }
  if (highpassHz > 0) {
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = highpassHz
    hp.Q.value = 0.5
    src.connect(hp).connect(level)
  } else {
    src.connect(level)
  }
  level.connect(master)
  if (reverb > 0) sendReverb(level, reverb)
  const startOffset = Math.max(0, Math.min(offset, buffer.duration - 0.02))
  src.start(when, startOffset)
  const remaining = buffer.duration - startOffset
  if (duration > 0) {
    const fadeOut = tailFade > 0 ? tailFade : 0.08
    const holdUntil = when + Math.min(remaining, Math.max(fadeIn, duration))
    level.gain.setValueAtTime(gain, holdUntil)
    level.gain.exponentialRampToValueAtTime(0.0001, holdUntil + fadeOut)
    src.stop(holdUntil + fadeOut + 0.03)
  } else if (tailFade > 0 && remaining > tailFade) {
    const fadeStart = when + remaining - tailFade
    level.gain.setValueAtTime(gain, fadeStart)
    level.gain.exponentialRampToValueAtTime(0.0001, when + remaining)
    src.stop(when + remaining + 0.02)
  }
  return true
}

function makeSoftClip(amount = 1.6) {
  const shaper = ctx.createWaveShaper()
  const size = 1024
  const curve = new Float32Array(size)
  for (let i = 0; i < size; i += 1) {
    const x = (i / (size - 1)) * 2 - 1
    curve[i] = Math.tanh(x * amount) / Math.tanh(amount)
  }
  shaper.curve = curve
  shaper.oversample = '2x'
  return shaper
}

function introVoice(out, { type, from, to = from, glide, amp, start, stop, pan = 0 }) {
  const osc = ctx.createOscillator()
  osc.type = type
  osc.frequency.setValueAtTime(from, start)
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, glide)
  const level = ctx.createGain()
  level.gain.value = amp
  osc.connect(level).connect(makePanner(pan)).connect(out)
  osc.start(start)
  osc.stop(stop)
}

/* Silenzio sospeso, riser caldo che sale fino all'alba, colpo profondo (sub-drop +
   braam) e coda lunga che decade mentre entra il titolo. */
function scheduleIntroScore(t0) {
  if (!ctx) return
  const cfg = AUDIO_CONFIG
  const start = t0 + cfg.introSilence
  const hit = t0 + cfg.introHitAt
  const end = hit + 3.4

  /* Riser: passa basso che si apre piano, mai oltre i 420 Hz. */
  const rise = ctx.createBiquadFilter()
  rise.type = 'lowpass'
  rise.Q.value = 0.7
  rise.frequency.setValueAtTime(130, start)
  rise.frequency.exponentialRampToValueAtTime(480, hit)
  const riseBus = ctx.createGain()
  riseBus.gain.setValueAtTime(0.0001, start)
  riseBus.gain.linearRampToValueAtTime(cfg.introRiserGain * 0.2, start + 0.45)
  riseBus.gain.exponentialRampToValueAtTime(cfg.introRiserGain, hit - 0.04)
  riseBus.gain.exponentialRampToValueAtTime(0.0001, hit + 0.3)
  rise.connect(riseBus).connect(master)
  sendReverb(riseBus, 0.25)
  const riseStop = hit + 0.35
  introVoice(rise, { type: 'sine', from: 34, to: 55, glide: hit, amp: 0.7, start, stop: riseStop })
  introVoice(rise, { type: 'sine', from: 34.4, to: 55.6, glide: hit, amp: 0.45, start, stop: riseStop })
  introVoice(rise, { type: 'sawtooth', from: 68, to: 110, glide: hit, amp: 0.3, start, stop: riseStop, pan: -0.3 })
  introVoice(rise, { type: 'sawtooth', from: 68.5, to: 110.8, glide: hit, amp: 0.3, start, stop: riseStop, pan: 0.3 })

  /* Sub-drop: 90 → 40 Hz. */
  const sub = ctx.createGain()
  sub.gain.setValueAtTime(0.0001, hit)
  sub.gain.linearRampToValueAtTime(cfg.introSubDrop, hit + 0.03)
  sub.gain.exponentialRampToValueAtTime(cfg.introSubDrop * 0.3, hit + 1.2)
  sub.gain.exponentialRampToValueAtTime(0.0001, end)
  sub.connect(master)
  sendReverb(sub, 0.2)
  introVoice(sub, { type: 'sine', from: 92, to: 40, glide: hit + 1.4, amp: 1, start: hit, stop: end + 0.05 })

  /* Braam: ottoni gravi sintetici, attacco netto e filtro che si richiude. */
  const brass = ctx.createBiquadFilter()
  brass.type = 'lowpass'
  brass.Q.value = 0.9
  brass.frequency.setValueAtTime(220, hit)
  brass.frequency.exponentialRampToValueAtTime(720, hit + 0.16)
  brass.frequency.exponentialRampToValueAtTime(110, end)
  const brassBus = ctx.createGain()
  brassBus.gain.setValueAtTime(0.0001, hit)
  brassBus.gain.linearRampToValueAtTime(cfg.introBraam, hit + 0.07)
  brassBus.gain.exponentialRampToValueAtTime(cfg.introBraam * 0.35, hit + 1.3)
  brassBus.gain.exponentialRampToValueAtTime(0.0001, end)
  brass.connect(makeSoftClip(2)).connect(brassBus).connect(master)
  sendReverb(brassBus, 0.75)
  ;[
    { from: 55, amp: 0.34, pan: -0.5 },
    { from: 55.45, amp: 0.34, pan: 0.5 },
    { from: 82.4, amp: 0.24, pan: -0.25 },
    { from: 82.85, amp: 0.24, pan: 0.25 },
    { from: 110.3, amp: 0.14, pan: 0 },
  ].forEach((voice) => {
    introVoice(brass, { type: 'sawtooth', ...voice, start: hit, stop: end + 0.05 })
  })

  /* Contorno cristallino, appena percettibile. */
  ;[
    { freq: 1174.66, delay: 0.1, pan: -0.35 },
    { freq: 1760, delay: 0.3, pan: 0.35 },
  ].forEach(({ freq, delay, pan }) => {
    const at = hit + delay
    const level = ctx.createGain()
    level.gain.setValueAtTime(0.0001, at)
    level.gain.linearRampToValueAtTime(cfg.introSparkGain, at + 0.4)
    level.gain.exponentialRampToValueAtTime(0.0001, at + 2)
    level.connect(master)
    sendReverb(level, 0.6)
    introVoice(level, { type: 'sine', from: freq, amp: 1, start: at, stop: at + 2.1, pan })
  })
}

/* ---------- API pubblica ---------- */
export function isSoundEnabled() {
  return enabled
}

export function isAudioRunning() {
  return Boolean(ctx && ctx.state === 'running')
}

export function subscribeSound(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function subscribeAudioState(listener) {
  stateListeners.add(listener)
  return () => stateListeners.delete(listener)
}

function openAudio(nextEnabled) {
  enabled = Boolean(nextEnabled)
  writeStored(enabled)
  emit()
  if (!enabled) return null
  const audio = ensureContext()
  if (!audio) return null
  unlocked = true
  if (audio.state === 'suspended') {
    audio.resume().then(() => emitAudioState()).catch(() => {})
  } else {
    emitAudioState()
  }
  openMaster()
  return audio
}

export function unlockAudio() {
  if (!enabled || (unlocked && ctx && ctx.state === 'running')) return
  if (openAudio(true) && gateMode) startThemeWhenReady()
}

export function setSoundEnabled(next) {
  if (next) {
    openAudio(true)
    startThemeWhenReady()
    return
  }
  enabled = false
  writeStored(false)
  emit()
  if (ctx && master) {
    const now = ctx.currentTime
    master.gain.cancelScheduledValues(now)
    master.gain.setValueAtTime(master.gain.value, now)
    master.gain.setTargetAtTime(0, now, 0.12)
  }
}

/* Click su "Avvia esperienza": il tema in corso continua (mai riavviato) e insieme
   parte la colonna del film. */
function startIntroAudioBed() {
  if (introAudioFired || !ctx) return
  introAudioFired = true
  const t0 = ctx.currentTime
  cinemaClockStart = t0
  gateMode = false
  if (theme) {
    /* Gia' in riproduzione dal Gate: sale e si apre, senza tagli. */
    rampTheme(AUDIO_CONFIG.themeGain, AUDIO_CONFIG.themeFadeIn)
    scheduleThemeDuck(t0)
    scheduleBed(t0)
  } else {
    startThemeWhenReady()
  }
  scheduleIntroScore(t0)
}

export function startCinemaAudio() {
  introAudioFired = false
  const audio = openAudio(true)
  if (!audio) return
  /* Stesso tick del click: t0 = ctx.currentTime appena il contesto è running
     (niente attesa della decodifica: i buffer sono già preloadati al mount). */
  if (audio.state === 'running') {
    startIntroAudioBed()
    return
  }
  audio
    .resume()
    .then(() => {
      if (ctx) startIntroAudioBed()
    })
    .catch(() => {})
}

/* Badge "Audio off · attiva" sulla Hero. */
export function enterIntroAudio() {
  gateMode = false
  const audio = openAudio(true)
  if (!audio) return
  if (audio.state === 'suspended') audio.resume().catch(() => {})
  startThemeWhenReady()
}

/* ---------- 5 voci UI distinte (zero file click.mp3) ---------- */

/* 1 — Nav: 3 micro-timbri vellutati alternati, jitter ±12%, filtro per sezione. */
export function playNavTick(category = 'default') {
  if (!canPlay()) return
  const nowMs = performance.now()
  if (nowMs - lastNavTick < AUDIO_CONFIG.navCooldownMs) return
  lastNavTick = nowMs
  const t = ctx.currentTime
  const jitter = 1 + (Math.random() * 2 - 1) * 0.12
  const voices = [
    { type: 'triangle', f0: 1950, f1: 1380, q: 2.2 },
    { type: 'sine', f0: 1620, f1: 1120, q: 1.6 },
    { type: 'triangle', f0: 2280, f1: 1640, q: 2.8 },
  ]
  const voice = voices[navVoiceIndex % voices.length]
  navVoiceIndex += 1
  const osc = ctx.createOscillator()
  osc.type = voice.type
  osc.frequency.setValueAtTime(voice.f0 * jitter, t)
  osc.frequency.exponentialRampToValueAtTime(voice.f1 * jitter, t + 0.022)
  const filter = ctx.createBiquadFilter()
  if (category === 'tech') {
    filter.type = 'bandpass'
    filter.frequency.value = 3200
    filter.Q.value = 3
  } else if (category === 'oceani') {
    filter.type = 'lowpass'
    filter.frequency.value = 1150
    filter.Q.value = 0.5
  } else if (category === 'azione') {
    filter.type = 'lowpass'
    filter.frequency.value = 780
    filter.Q.value = 0.9
  } else {
    filter.type = 'bandpass'
    filter.frequency.value = voice.q * 900
    filter.Q.value = voice.q
  }
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.linearRampToValueAtTime(AUDIO_CONFIG.navGain, t + 0.0025)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.022)
  osc.connect(filter).connect(gain).connect(master)
  osc.start(t)
  osc.stop(t + 0.03)
}

/* 2 — Chapter whoosh: soffio d'aria spaziale 0.65s, gain 0.16, pan stereo leggero. */
export function playChapterWhoosh(direction = 1) {
  if (!canPlay()) return
  const nowMs = performance.now()
  if (nowMs - lastWhoosh < AUDIO_CONFIG.whooshCooldownMs) return
  lastWhoosh = nowMs
  const t = ctx.currentTime
  const dir = direction >= 0 ? 1 : -1
  const tail = AUDIO_CONFIG.chapterWhooshTail
  const src = ctx.createBufferSource()
  src.buffer = getNoiseBuffer(2)
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.Q.value = 0.6
  filter.frequency.setValueAtTime(260, t)
  filter.frequency.exponentialRampToValueAtTime(900, t + 0.22)
  filter.frequency.exponentialRampToValueAtTime(180, t + tail)
  const pan = makePanner(-0.38 * dir)
  pan.pan.setValueAtTime(-0.38 * dir, t)
  pan.pan.linearRampToValueAtTime(0.38 * dir, t + tail)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.linearRampToValueAtTime(AUDIO_CONFIG.chapterWhooshGain, t + 0.2)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + tail)
  src.connect(filter).connect(gain).connect(pan).connect(master)
  sendReverb(gain, 0.28)
  src.start(t)
  src.stop(t + tail + 0.03)
}

/* 3 — Pressione UI: thump profondo e morbido (65ms). */
export function playUiPress() {
  if (!canPlay()) return
  const nowMs = performance.now()
  if (nowMs - lastUiPress < AUDIO_CONFIG.uiCooldownMs) return
  lastUiPress = nowMs
  const t = ctx.currentTime
  const osc = ctx.createOscillator()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(145, t)
  osc.frequency.exponentialRampToValueAtTime(72, t + 0.065)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.linearRampToValueAtTime(AUDIO_CONFIG.uiGain, t + 0.004)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.065)
  osc.connect(gain).connect(master)
  osc.start(t)
  osc.stop(t + 0.07)
  const tip = ctx.createOscillator()
  tip.type = 'triangle'
  tip.frequency.setValueAtTime(880, t)
  tip.frequency.exponentialRampToValueAtTime(520, t + 0.016)
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 1400
  filter.Q.value = 0.6
  const tipGain = ctx.createGain()
  tipGain.gain.setValueAtTime(0.0001, t)
  tipGain.gain.linearRampToValueAtTime(0.045, t + 0.002)
  tipGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.02)
  tip.connect(filter).connect(tipGain).connect(master)
  tip.start(t)
  tip.stop(t + 0.025)
}

/* 4 — Toggle (IT | EN, Mute/Unmute): doppio micro-impulso distinto. */
/* Firma sonora di ogni capitolo, breve e bassa: bip di circuito (tech), fruscio di
   stoffa (fashion), bolle e sonar (oceani), accordo caldo (azione). */
let lastChapterSound = 0
function chapterTone(out, { type = 'sine', from, to = from, at = 0, attack = 0.01, decay = 0.2, level = 0.04 }) {
  const when = ctx.currentTime + at
  const osc = ctx.createOscillator()
  osc.type = type
  osc.frequency.setValueAtTime(from, when)
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, when + attack + decay * 0.6)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, when)
  gain.gain.exponentialRampToValueAtTime(level, when + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, when + attack + decay)
  osc.connect(gain).connect(out)
  osc.start(when)
  osc.stop(when + attack + decay + 0.05)
}

export function playChapterSound(section) {
  if (!canPlay()) return
  const nowMs = performance.now()
  if (nowMs - lastChapterSound < 1400) return
  lastChapterSound = nowMs
  const out = ctx.createGain()
  const soft = ctx.createBiquadFilter()
  soft.type = 'lowpass'
  soft.frequency.value = 5200
  out.connect(soft).connect(master)
  sendReverb(soft, 0.35)

  if (section === 'tech') {
    ;[880, 1318.5, 1046.5, 1760].forEach((from, index) =>
      chapterTone(out, { type: 'square', from, at: index * 0.065, decay: 0.05, level: 0.016 }),
    )
  } else if (section === 'fashion') {
    const t = ctx.currentTime
    ;[0, 0.22].forEach((offset) => {
      const source = ctx.createBufferSource()
      source.buffer = getNoiseBuffer(2)
      const band = ctx.createBiquadFilter()
      band.type = 'bandpass'
      band.Q.value = 1.4
      band.frequency.setValueAtTime(1400, t + offset)
      band.frequency.exponentialRampToValueAtTime(4600, t + offset + 0.2)
      const gain = ctx.createGain()
      gain.gain.setValueAtTime(0.0001, t + offset)
      gain.gain.exponentialRampToValueAtTime(0.075, t + offset + 0.07)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.26)
      source.connect(band).connect(gain).connect(out)
      source.start(t + offset)
      source.stop(t + offset + 0.3)
    })
  } else if (section === 'oceani') {
    ;[320, 430, 380, 560].forEach((from, index) =>
      chapterTone(out, { from, to: from * 2.3, at: index * 0.11, decay: 0.09, level: 0.04 }),
    )
    chapterTone(out, { from: 740, at: 0.5, decay: 1.4, level: 0.035 })
  } else if (section === 'azione') {
    ;[293.66, 369.99, 440, 587.33].forEach((from, index) =>
      chapterTone(out, { type: 'triangle', from, at: index * 0.07, attack: 0.28, decay: 1.3, level: 0.028 }),
    )
  }
}

/* Stella cadente lanciata con un clic: soffio cristallino che scende e attraversa
   lo stereo, con tre armoniche di vetro. pan -1..1 = posizione del clic. */
let lastStarfall = 0
export function playStarfall(pan = 0) {
  if (!canPlay()) return
  const nowMs = performance.now()
  if (nowMs - lastStarfall < 250) return
  lastStarfall = nowMs
  const t = ctx.currentTime
  const out = makePanner(Math.max(-0.8, Math.min(0.8, pan)))
  out.connect(master)
  sendReverb(out, 0.3)

  const air = ctx.createBufferSource()
  air.buffer = getNoiseBuffer(2)
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.Q.value = 7
  band.frequency.setValueAtTime(6200, t)
  band.frequency.exponentialRampToValueAtTime(900, t + 1.0)
  const airGain = ctx.createGain()
  airGain.gain.setValueAtTime(0.0001, t)
  airGain.gain.exponentialRampToValueAtTime(0.09, t + 0.12)
  airGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.1)
  air.connect(band).connect(airGain).connect(out)
  air.start(t)
  air.stop(t + 1.15)

  ;[2349.3, 1760, 1174.7].forEach((frequency, index) => {
    const when = t + 0.05 + index * 0.11
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = frequency
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, when)
    gain.gain.exponentialRampToValueAtTime(0.045, when + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.7)
    osc.connect(gain).connect(out)
    osc.start(when)
    osc.stop(when + 0.75)
  })
}

export function playToggle() {
  if (!canPlay()) return
  const t = ctx.currentTime
  ;[
    { at: 0, f0: 1380, f1: 980 },
    { at: 0.045, f0: 920, f1: 640 },
  ].forEach(({ at, f0, f1 }) => {
    const when = t + at
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(f0, when)
    osc.frequency.exponentialRampToValueAtTime(f1, when + 0.02)
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 2600
    filter.Q.value = 0.6
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, when)
    gain.gain.linearRampToValueAtTime(AUDIO_CONFIG.toggleGain, when + 0.003)
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.03)
    osc.connect(filter).connect(gain).connect(master)
    osc.start(when)
    osc.stop(when + 0.04)
  })
}

/* 5 — Slider (calcolatore Fast Fashion): tic ovattato, pitch sale col valore. */
export function playSliderTick(normValue = 0.5) {
  if (!canPlay()) return
  const nowMs = performance.now()
  if (nowMs - lastSliderTick < AUDIO_CONFIG.sliderCooldownMs) return
  lastSliderTick = nowMs
  const t = ctx.currentTime
  const norm = Math.max(0, Math.min(1, Number(normValue) || 0))
  const jitter = 1 + (Math.random() * 2 - 1) * 0.04
  const base = (320 + norm * 480) * jitter
  const osc = ctx.createOscillator()
  osc.type = 'triangle'
  osc.frequency.setValueAtTime(base, t)
  osc.frequency.exponentialRampToValueAtTime(base * 0.72, t + 0.014)
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(900 + norm * 700, t)
  filter.Q.value = 0.7
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.linearRampToValueAtTime(AUDIO_CONFIG.sliderGain, t + 0.0015)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.014)
  osc.connect(filter).connect(gain).connect(master)
  osc.start(t)
  osc.stop(t + 0.02)
}

/* Quiz Liquid Glass: armoniche cristalline sine/triangle con filtro bandpass morbido
   e riverbero corto sopra il tema (hover, risposta esatta/sbagliata, Avanti, riepilogo). */
export function playQuizHover() {
  if (!canPlay()) return
  const nowMs = performance.now()
  if (nowMs - lastQuizHover < 110) return
  lastQuizHover = nowMs
  const t = ctx.currentTime
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = 2350
  filter.Q.value = 1.4
  filter.connect(master)
  sendReverb(filter, 0.16)
  const osc = ctx.createOscillator()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(1760, t)
  osc.frequency.exponentialRampToValueAtTime(2093, t + 0.045)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.linearRampToValueAtTime(0.022, t + 0.005)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.065)
  osc.connect(gain).connect(filter)
  osc.start(t)
  osc.stop(t + 0.075)
}

export function playQuizNext() {
  if (!canPlay()) return
  const nowMs = performance.now()
  if (nowMs - lastUiPress < AUDIO_CONFIG.uiCooldownMs) return
  lastUiPress = nowMs
  const t = ctx.currentTime
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = 1750
  filter.Q.value = 1.15
  filter.connect(master)
  sendReverb(filter, 0.24)
  ;[
    { type: 'sine', f0: 587.33, f1: 783.99, amp: 0.055, delay: 0, dur: 0.11 },
    { type: 'triangle', f0: 1174.66, f1: 1567.98, amp: 0.028, delay: 0.015, dur: 0.13 },
  ].forEach(({ type, f0, f1, amp, delay, dur }) => {
    const at = t + delay
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(f0, at)
    osc.frequency.exponentialRampToValueAtTime(f1, at + dur)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.linearRampToValueAtTime(amp, at + 0.006)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur)
    osc.connect(gain).connect(filter)
    osc.start(at)
    osc.stop(at + dur + 0.02)
  })
}

export function playCorrect() {
  if (!canPlay()) return
  const now = ctx.currentTime
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = 1480
  filter.Q.value = 0.72
  filter.connect(master)
  sendReverb(filter, 0.34)
  ;[
    { freq: 587.33, type: 'sine', amp: 0.072, delay: 0, dur: 0.68 },
    { freq: 880, type: 'triangle', amp: 0.044, delay: 0.026, dur: 0.72 },
    { freq: 1318.51, type: 'sine', amp: 0.022, delay: 0.052, dur: 0.62 },
  ].forEach(({ freq, type, amp, delay, dur }) => {
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.value = freq
    const gain = ctx.createGain()
    const t = now + delay
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.linearRampToValueAtTime(amp, t + 0.018)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(gain).connect(filter)
    osc.start(t)
    osc.stop(t + dur + 0.03)
  })
}

export function playWrong() {
  if (!canPlay()) return
  const now = ctx.currentTime
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = 390
  filter.Q.value = 0.95
  filter.connect(master)
  sendReverb(filter, 0.2)
  ;[
    { f0: 210, f1: 132, type: 'sine', amp: 0.075, dur: 0.17 },
    { f0: 420, f1: 294, type: 'triangle', amp: 0.024, dur: 0.11 },
  ].forEach(({ f0, f1, type, amp, dur }) => {
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(f0, now)
    osc.frequency.exponentialRampToValueAtTime(f1, now + dur)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(amp, now + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur)
    osc.connect(gain).connect(filter)
    osc.start(now)
    osc.stop(now + dur + 0.02)
  })
}

/* Ducking morbido del tema mentre suona quiz-sting: evita due armonie insieme. */
function duckThemeForQuiz() {
  if (!ctx || !theme) return
  const cfg = AUDIO_CONFIG
  const g = theme.bus.gain
  const now = ctx.currentTime
  const low = cfg.bedGain * cfg.quizDuckFactor
  g.cancelScheduledValues(now)
  g.setValueAtTime(g.value, now)
  g.linearRampToValueAtTime(low, now + cfg.quizDuckIn)
  g.setValueAtTime(low, now + cfg.quizDuckHold)
  g.linearRampToValueAtTime(cfg.bedGain, now + cfg.quizDuckHold + cfg.quizDuckOut)
}

/* Punteggio finale: scintilla vetrosa cristallina + quiz-sting.mp3 con ducking. */
export function playSummary() {
  if (!canPlay()) return
  const now = ctx.currentTime
  const glassBus = ctx.createBiquadFilter()
  glassBus.type = 'bandpass'
  glassBus.frequency.value = 2050
  glassBus.Q.value = 0.82
  glassBus.connect(master)
  sendReverb(glassBus, 0.34)
  ;[
    { freq: 880, type: 'sine', amp: 0.028, delay: 0 },
    { freq: 1174.66, type: 'triangle', amp: 0.022, delay: 0.032 },
    { freq: 1760, type: 'sine', amp: 0.016, delay: 0.064 },
  ].forEach(({ freq, type, amp, delay }) => {
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.value = freq
    const vGain = ctx.createGain()
    const at = now + delay
    vGain.gain.setValueAtTime(0.0001, at)
    vGain.gain.linearRampToValueAtTime(amp, at + 0.016)
    vGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.56)
    osc.connect(vGain).connect(glassBus)
    osc.start(at)
    osc.stop(at + 0.6)
  })
  if (playSample('quizSting', { gain: AUDIO_CONFIG.quizStingGain, reverb: 0.2, tailFade: 1.4 })) {
    duckThemeForQuiz()
    return
  }
  const notes = [146.83, 220, 329.63, 369.99, 440]
  const bus = ctx.createGain()
  bus.gain.setValueAtTime(0.0001, now)
  bus.gain.linearRampToValueAtTime(0.085, now + 0.12)
  bus.gain.exponentialRampToValueAtTime(0.0001, now + 0.9)
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(460, now)
  filter.frequency.linearRampToValueAtTime(1600, now + 0.35)
  filter.Q.value = 0.35
  bus.connect(filter).connect(master)
  sendReverb(bus, 0.3)
  notes.forEach((freq, index) => {
    const osc = ctx.createOscillator()
    osc.type = index < 2 ? 'triangle' : 'sine'
    osc.frequency.value = freq
    const voice = ctx.createGain()
    voice.gain.setValueAtTime(0.0001, now)
    voice.gain.linearRampToValueAtTime(index < 2 ? 0.75 : 0.55, now + 0.08 + index * 0.02)
    voice.gain.exponentialRampToValueAtTime(0.0001, now + 0.72 + index * 0.03)
    osc.connect(voice).connect(makePanner(-0.4 + index * 0.2)).connect(bus)
    osc.start(now)
    osc.stop(now + 0.95)
  })
}

function canPlay() {
  return enabled && ctx && unlocked && ctx.state === 'running'
}

if (typeof window !== 'undefined') {
  preloadRaw()
  /* Questi controlli decidono da soli cosa fare con l'audio. */
  const OWN_AUDIO =
    '.intro-loader__start, .intro-loader__mute, .intro-loader__skip, .sound-toggle, .audio-nudge'
  const onFirstGesture = (event) => {
    if (event.type === 'keydown' && (event.key === 'Escape' || event.key === 'Tab')) return
    if (event.target instanceof Element && event.target.closest(OWN_AUDIO)) return
    unlockAudio()
    window.removeEventListener('pointerdown', onFirstGesture)
    window.removeEventListener('keydown', onFirstGesture)
    window.removeEventListener('touchend', onFirstGesture)
  }
  window.addEventListener('pointerdown', onFirstGesture, { passive: true })
  window.addEventListener('keydown', onFirstGesture)
  window.addEventListener('touchend', onFirstGesture, { passive: true })
}
