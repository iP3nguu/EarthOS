/* Dizionario centralizzato IT / EN + dati della parola multilingua e delle 10 animazioni. */

export const LANGUAGES = ['it', 'en']
export const DEFAULT_LANG = 'it'
export const LANG_STORAGE_KEY = 'earthos_lang'

/* Le 10 lingue della parola "Terra" nella Hero (stile Merci). */
export const HERO_WORDS = [
  { word: 'Terra', lang: 'it', label: 'Italiano', script: 'latin', dir: 'ltr', pre: 'per la' },
  { word: 'Earth', lang: 'en', label: 'English', script: 'latin', dir: 'ltr', pre: 'for' },
  { word: 'Terre', lang: 'fr', label: 'Français', script: 'latin', dir: 'ltr', pre: 'pour la' },
  { word: 'Tierra', lang: 'es', label: 'Español', script: 'latin', dir: 'ltr', pre: 'por la' },
  { word: 'Erde', lang: 'de', label: 'Deutsch', script: 'latin', dir: 'ltr', pre: 'für die' },
  { word: '地球', lang: 'ja', label: '日本語', script: 'cjk', dir: 'ltr', pre: '' },
  { word: '지구', lang: 'ko', label: '한국어', script: 'cjk', dir: 'ltr', pre: '' },
  { word: 'Земля', lang: 'ru', label: 'Русский', script: 'cyrillic', dir: 'ltr', pre: '' },
  { word: 'Γη', lang: 'el', label: 'Ελληνικά', script: 'greek', dir: 'ltr', pre: '' },
  { word: 'الأرض', lang: 'ar', label: 'العربية', script: 'arabic', dir: 'rtl', pre: '' },
]

/* Le 10 modalità di animazione selezionabili dalla pill bar. */
export const WORD_MODES = [
  { id: 'blur', label: 'Blur' },
  { id: 'slide', label: 'Slide' },
  { id: 'rise', label: 'Rise' },
  { id: 'zoom', label: 'Zoom' },
  { id: 'flip', label: 'Flip' },
  { id: 'wave', label: 'Wave' },
  { id: 'type', label: 'Type' },
  { id: 'scramble', label: 'Scramble' },
  { id: 'spring', label: 'Spring' },
  { id: 'split', label: 'Split' },
]

/* Formattazione numerica legata alla lingua: 2.700 L (IT) / 2,700 L (EN). */
export function formatNumber(amount, decimals = 0, grouped = false, lang = DEFAULT_LANG) {
  const separator = lang === 'en' ? ',' : '.'
  if (grouped) {
    return String(Math.round(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, separator)
  }
  const fixed = amount.toFixed(decimals)
  return lang === 'en' ? fixed : fixed.replace('.', ',')
}

export function formatFigure(figure, amount, lang = DEFAULT_LANG) {
  const text = formatNumber(amount, figure.decimals, figure.grouped, lang)
  return figure.suffix ? `${text} ${figure.suffix}` : text
}

export function formatPercent(value, lang = DEFAULT_LANG) {
  const fixed = value.toFixed(1)
  return `${lang === 'en' ? fixed : fixed.replace('.', ',')}%`
}

const FIGURE_TECH = { target: 62, decimals: 0, suffix: 'Mt', grouped: false }
const FIGURE_FASHION = { target: 2700, decimals: 0, suffix: 'L', grouped: true }
const FIGURE_OCEANI = { target: 11, decimals: 0, suffix: 'Mt', grouped: false }

export const translations = {
  it: {
    meta: {
      title: 'EARTH OS — No Reset per la Terra',
      description:
        "No Reset for Earth: un percorso tra tecnologia, moda e oceani per la salvaguardia dell'ambiente. 62 Mt di e-waste, 2.700 L per una T-shirt, 11 Mt di plastica negli oceani.",
    },
    a11y: {
      skip: 'Vai al contenuto',
      mainNav: 'Navigazione principale',
      openMenu: 'Apri menu',
      closeMenu: 'Chiudi menu',
      brandHome: "EarthOS — torna all'inizio",
      chapterNav: 'Capitoli',
    },
    audio: {
      enable: 'Audio',
      disable: 'Mute',
      group: 'Audio di sottofondo',
    },
    nav: {
      links: [
        { id: 'tech', href: '#tech', label: 'Tech & E-Waste' },
        { id: 'fashion', href: '#fashion', label: 'Fast Fashion' },
        { id: 'oceani', href: '#oceani', label: 'Oceani' },
        { id: 'azione', href: '#azione', label: 'Azione' },
      ],
      cta: 'Agisci ora',
      langGroup: 'Lingua del sito',
    },
    hero: {
      line1: 'No Reset',
      titleAria: 'No Reset per la Terra',
      subtitle: 'Non esiste il tasto reset per il pianeta.',
      cta: 'Esplora il progetto',
      fxToggle: 'Effetti',
      fxPause: 'Metti in pausa il ciclo',
      fxResume: 'Avvia il ciclo',
      wordGroup: 'Animazione della parola',
      wordLabel: 'Parola in 10 lingue',
    },
    chapters: {
      cardTag: 'Dato chiave',
      tech: {
        number: '01',
        kicker: 'Tech & E-Waste',
        sub: 'Tecnologia e rifiuti elettronici',
        slogan: [[{ text: 'Aggiorna il sistema,' }], [{ text: 'non ' }, { em: 'il pianeta' }]],
        body:
          'Ogni anno milioni di dispositivi vengono sostituiti prima di essere davvero vecchi. ' +
          'Smartphone, laptop e server consumano energia e risorse per nascere, e finiscono troppo presto ' +
          'tra i rifiuti elettronici: il flusso di rifiuti che cresce più in fretta al mondo.',
        card: {
          figure: FIGURE_TECH,
          label: 'di e-waste prodotti ogni anno',
          meter: { value: 22.3, label: 'Raccolto e riciclato correttamente' },
          source: 'Fonte: Global E-waste Monitor 2024 · ONU',
        },
      },
      fashion: {
        number: '02',
        kicker: 'Fast Fashion',
        sub: 'Moda usa-e-getta',
        slogan: [[{ text: 'Il tuo stile non deve' }], [{ text: 'costare ' }, { em: 'un pianeta' }]],
        body:
          'Capi a basso prezzo, nuove collezioni ogni settimana, vestiti indossati poche volte. ' +
          'La fast fashion trasforma la moda in un consumo usa-e-getta: consuma acqua ed energia, ' +
          'inquina i fiumi con le tinture e genera montagne di rifiuti tessili.',
        card: {
          figure: FIGURE_FASHION,
          figureNote: 'per 1 T-shirt',
          label: "d'acqua per una sola T-shirt in cotone",
          calculator: {
            label: 'T-shirt / anno',
            aria: 'T-shirt acquistate in un anno',
            perYear: 'L / anno',
            approx: '≈',
            showers: 'docce',
            days: 'giorni di acqua potabile',
          },
          facts: ['10% delle emissioni globali di CO₂', '20% delle acque reflue industriali'],
          source: 'Fonti: UNECE · UNEP · WWF',
        },
      },
      oceani: {
        number: '03',
        kicker: 'Oceani & Microplastiche',
        sub: 'Mari, plastica e biodiversità',
        slogan: [
          [{ text: 'Più pesce, meno plastica' }],
          [{ text: 'Il mare non è ' }, { em: 'il nostro cestino' }],
        ],
        body:
          'Plastica, microplastiche e reti abbandonate finiscono in mare e si accumulano sulle spiagge, ' +
          'nei fondali e nella catena alimentare. Gli oceani producono circa metà dell’ossigeno che respiriamo ' +
          'e regolano il clima: proteggerli significa proteggere noi.',
        card: {
          figure: FIGURE_OCEANI,
          label: 'di plastica finiscono negli oceani ogni anno',
          facts: ['85% dei rifiuti marini è plastica', 'Solo il 9% della plastica viene riciclata'],
          source: 'Fonti: UNEP · OECD',
        },
      },
      azione: {
        number: '04',
        kicker: 'Azione',
        sub: 'Cosa possiamo fare, da oggi',
        slogan: [[{ text: 'Non serve essere perfetti' }], [{ em: 'Serve iniziare' }]],
        body:
          'Il cambiamento non arriva da un gesto eroico, ma da abitudini ripetute ogni giorno. ' +
          'Scegli una o due azioni concrete, portale a scuola, in famiglia e tra gli amici: il resto seguirà.',
      },
    },
    greta: {
      tag: 'Brano letto in classe · Greta Thunberg',
      quote: [{ text: '«La nostra casa è ' }, { em: 'in fiamme' }, { text: '»' }],
      source:
        'Greta Thunberg, discorso al World Economic Forum di Davos, 2019: «Voglio che agiate come se la nostra casa fosse in fiamme. Perché lo è.»',
    },
    actions: [
      {
        track: 'Tech & E-Waste',
        title: 'Ripara, aggiorna, ricicla',
        text:
          'Allunga la vita dei tuoi dispositivi e portali in un centro RAEE: dentro uno smartphone ' +
          'ci sono metalli preziosi e sostanze inquinanti.',
      },
      {
        track: 'Fast Fashion',
        title: 'Compra meno, scegli meglio',
        text:
          'Scegli capi di qualità, usato e scambio tra amici. Un vestito indossato più volte ' +
          'è il gesto più sostenibile che esista.',
      },
      {
        track: 'Oceani',
        title: 'Di’ no alla plastica monouso',
        text:
          'Borraccia, shopper riutilizzabile e merende senza involucri: ridurre la plastica alla fonte ' +
          'è più efficace che riciclarla.',
      },
      {
        track: 'Azione',
        title: 'Fai sentire la tua voce',
        text:
          'Condividi i numeri che hai scoperto, partecipa alle iniziative della scuola e coinvolgi ' +
          'amici e famiglia: le abitudini si contagiano.',
      },
    ],
    outro: {
      line: [{ text: 'Il pianeta non ha un tasto reset. ' }, { em: 'Tu puoi ricominciare da un gesto' }],
      backTop: 'Torna all’inizio',
    },
    footer: {
      meta: 'No Reset per la Terra',
      note: "Progetto scolastico sulla salvaguardia dell'ambiente",
      replay: 'Rivedi intro',
    },
    hud: {
      top: 'ORBITA: LEO · ALT: 408 KM · STATO: LIVE',
      tech: 'CH 01 // TELEMETRIA E-WASTE · 62 MT/ANNO',
      fashion: 'CH 02 // IMPRONTA IDRICA · 2.700 L/UNITÀ',
      oceani: 'CH 03 // PLASTICA NEGLI OCEANI · 11 MT/ANNO',
      azione: 'CH 04 // PROTOCOLLO AZIONE · 04 PASSI',
    },
    quiz: {
      open: 'Metti alla prova quello che sai · 60s',
      title: 'Earth OS · Quiz',
      close: 'Chiudi',
      progress: 'Domanda {current} di {total}',
      time: 'Tempo',
      correct: 'Esatto',
      wrong: 'Non proprio',
      next: 'Avanti',
      finish: 'Vedi il risultato',
      retry: 'Riprova',
      back: 'Torna all’azione',
      copy: 'Copia risultato',
      copied: 'Copiato',
      scoreLabel: 'Risposte corrette',
      statAnswers: 'Risposte',
      statAccuracy: 'Precisione',
      statTime: 'Tempo',
      reviewHint: 'Seleziona un segmento 1–5 per rivedere la risposta',
      keywords: ['e-waste', 'acqua', 'plastica', 'riciclata correttamente', 'rifiuti marini'],
      timeUp: 'Tempo scaduto',
      sourceLabel: 'Fonte',
      resultGood: 'Conosci i numeri del pianeta',
      resultMid: 'Buon inizio: qualche numero da ripassare',
      resultLow: 'Riprova: i numeri del pianeta contano',
      actionTitle: 'Il tuo prossimo gesto',
      action:
        'Oggi scegli un gesto concreto: ripara un dispositivo, rifiuta una bottiglia monouso o condividi un numero con un amico',
      questions: [
        {
          q: 'Quanto e-waste viene prodotto ogni anno nel mondo?',
          options: ['62 Mt', '11 Mt', '2.700 Mt', '6 Mt'],
          answer: 0,
          note: 'Circa 62 milioni di tonnellate ogni anno.',
          source: 'Global E-waste Monitor 2024 · ONU',
        },
        {
          q: 'Quanta acqua serve per una sola T-shirt in cotone?',
          options: ['270 L', '2.700 L', '27.000 L', '27 L'],
          answer: 1,
          note: 'Circa 2.700 litri: più di tre anni e mezzo di acqua potabile, a 2 litri al giorno.',
          source: 'WWF',
        },
        {
          q: 'Quanta plastica finisce negli oceani ogni anno?',
          options: ['1 Mt', '62 Mt', '11 Mt', '110 Mt'],
          answer: 2,
          note: 'Circa 11 milioni di tonnellate ogni anno.',
          source: 'UNEP',
        },
        {
          q: 'Quale quota di e-waste viene raccolta e riciclata correttamente?',
          options: ['5%', '50%', '85%', '22,3%'],
          answer: 3,
          note: 'Poco più di un quinto: il resto va perso.',
          source: 'Global E-waste Monitor 2024 · ONU',
        },
        {
          q: 'Quale percentuale dei rifiuti marini è plastica?',
          options: ['9%', '85%', '40%', '60%'],
          answer: 1,
          note: 'L’85% dei rifiuti marini è plastica; solo il 9% della plastica viene riciclata.',
          source: 'UNEP',
        },
      ],
    },
    intro: {
      label: 'Intro Earth OS',
      skip: 'Salta intro',
      mono: 'No Reset per la Terra',
      audioOff: 'Audio off · attiva',
      tapSound: "Tocca per l'audio",
      gateStart: 'Avvia esperienza',
      gateRestart: 'Riavvia esperienza',
      gateNoAudio: 'Entra senza audio',
    },
  },

  en: {
    meta: {
      title: 'EARTH OS — No Reset for Earth',
      description:
        'No Reset for Earth: a journey through technology, fashion and oceans to protect the environment. 62 Mt of e-waste, 2,700 L for a T-shirt, 11 Mt of plastic in the oceans.',
    },
    a11y: {
      skip: 'Skip to content',
      mainNav: 'Main navigation',
      openMenu: 'Open menu',
      closeMenu: 'Close menu',
      brandHome: 'EarthOS — back to top',
      chapterNav: 'Chapters',
    },
    audio: {
      enable: 'Audio',
      disable: 'Mute',
      group: 'Background audio',
    },
    nav: {
      links: [
        { id: 'tech', href: '#tech', label: 'Tech & E-Waste' },
        { id: 'fashion', href: '#fashion', label: 'Fast Fashion' },
        { id: 'oceani', href: '#oceani', label: 'Oceans' },
        { id: 'azione', href: '#azione', label: 'Action' },
      ],
      cta: 'Take action',
      langGroup: 'Site language',
    },
    hero: {
      line1: 'No Reset',
      titleAria: 'No Reset for Earth',
      subtitle: 'There is no reset button for the planet.',
      cta: 'Explore the mission',
      fxToggle: 'FX',
      fxPause: 'Pause cycle',
      fxResume: 'Start cycle',
      wordGroup: 'Word animation',
      wordLabel: 'Word in 10 languages',
    },
    chapters: {
      cardTag: 'Key figure',
      tech: {
        number: '01',
        kicker: 'Tech & E-Waste',
        sub: 'Technology & electronic waste',
        slogan: [
          [{ text: 'Upgrade the system,' }],
          [{ text: 'not ' }, { em: 'the planet' }],
        ],
        body:
          'Every year millions of devices are replaced long before they are truly old. ' +
          'Smartphones, laptops and servers consume energy and resources to be made — and end up too soon ' +
          'in e-waste: the fastest-growing waste stream in the world.',
        card: {
          figure: FIGURE_TECH,
          label: 'of e-waste generated every year',
          meter: { value: 22.3, label: 'Collected and properly recycled' },
          source: 'Source: Global E-waste Monitor 2024 · UN',
        },
      },
      fashion: {
        number: '02',
        kicker: 'Fast Fashion',
        sub: 'Disposable fashion',
        slogan: [
          [{ text: "Your style shouldn't" }],
          [{ text: 'cost ' }, { em: 'a planet' }],
        ],
        body:
          'Cheap clothes, new collections every week, outfits worn only a few times. ' +
          'Fast fashion turns style into a disposable habit: it consumes water and energy, ' +
          'pollutes rivers with dyes and piles up mountains of textile waste.',
        card: {
          figure: FIGURE_FASHION,
          figureNote: 'per 1 T-shirt',
          label: 'of water for a single cotton T-shirt',
          calculator: {
            label: 'T-shirts / year',
            aria: 'T-shirts bought in a year',
            perYear: 'L / year',
            approx: '≈',
            showers: 'showers',
            days: 'days of drinking water',
          },
          facts: ['10% of global CO₂ emissions', '20% of industrial wastewater'],
          source: 'Sources: UNECE · UNEP · WWF',
        },
      },
      oceani: {
        number: '03',
        kicker: 'Oceans & Microplastics',
        sub: 'Seas, plastic and biodiversity',
        slogan: [
          [{ text: 'More fish, less plastic' }],
          [{ text: 'The sea is not ' }, { em: 'our trash can' }],
        ],
        body:
          'Plastic, microplastics and abandoned fishing nets end up in the sea and pile up on beaches, ' +
          'on the seabed and in the food chain. The oceans produce about half of the oxygen we breathe ' +
          'and regulate the climate: protecting them means protecting ourselves.',
        card: {
          figure: FIGURE_OCEANI,
          label: 'of plastic enters the oceans every year',
          facts: ['85% of marine litter is plastic', 'Only 9% of plastic is recycled'],
          source: 'Sources: UNEP · OECD',
        },
      },
      azione: {
        number: '04',
        kicker: 'Action',
        sub: 'What we can do, starting today',
        slogan: [[{ text: "You don't have to be perfect" }], [{ em: 'Start today' }]],
        body:
          "Change doesn't come from one heroic gesture, but from habits repeated every day. " +
          'Pick one or two concrete actions and bring them to school, home and among friends: the rest will follow.',
      },
    },
    greta: {
      tag: 'Speech read in class · Greta Thunberg',
      quote: [{ text: '“Our house is ' }, { em: 'on fire' }, { text: '”' }],
      source:
        'Greta Thunberg, speech at the World Economic Forum in Davos, 2019: “I want you to act as if our house is on fire. Because it is.”',
    },
    actions: [
      {
        track: 'Tech & E-Waste',
        title: 'Repair, upgrade, recycle',
        text:
          'Extend the life of your devices and take them to an e-waste centre: a smartphone holds ' +
          'precious metals and polluting substances.',
      },
      {
        track: 'Fast Fashion',
        title: 'Buy less, choose well',
        text:
          'Choose quality pieces, second-hand and clothes swaps with friends. An outfit worn again and again ' +
          'is the most sustainable choice there is.',
      },
      {
        track: 'Oceans',
        title: 'Say no to single-use plastic',
        text:
          'Reusable bottle, shopping bag and snacks without wrappers: cutting plastic at the source ' +
          'is more effective than recycling it.',
      },
      {
        track: 'Action',
        title: 'Speak up',
        text:
          'Share the numbers you discovered, join school initiatives and involve friends and family: ' +
          'habits are contagious.',
      },
    ],
    outro: {
      line: [{ text: 'The planet has no reset button. ' }, { em: 'You can start again with one gesture.' }],
      backTop: 'Back to top',
    },
    footer: {
      meta: 'No Reset for Earth',
      note: 'School project on protecting our planet',
      replay: 'Replay intro',
    },
    hud: {
      top: 'ORBIT: LEO · ALT: 408 KM · STATUS: LIVE',
      tech: 'CH 01 // E-WASTE TELEMETRY · 62 MT/YR',
      fashion: 'CH 02 // WATER FOOTPRINT · 2,700 L/UNIT',
      oceani: 'CH 03 // OCEAN PLASTICS · 11 MT/YR',
      azione: 'CH 04 // ACTION PROTOCOL · 04 STEPS',
    },
    quiz: {
      open: 'Test what you know · 60s',
      title: 'Earth OS · Quiz',
      close: 'Close',
      progress: 'Question {current} of {total}',
      time: 'Time',
      correct: 'Correct',
      wrong: 'Not quite',
      next: 'Next',
      finish: 'See result',
      retry: 'Try again',
      back: 'Back to action',
      copy: 'Copy result',
      copied: 'Copied',
      scoreLabel: 'Correct answers',
      statAnswers: 'Answers',
      statAccuracy: 'Accuracy',
      statTime: 'Time',
      reviewHint: 'Select a segment 1–5 to review an answer',
      keywords: ['e-waste', 'water', 'plastic', 'properly recycled', 'marine litter'],
      timeUp: 'Time is up',
      sourceLabel: 'Source',
      resultGood: 'You know the planet’s numbers',
      resultMid: 'Good start: a few numbers to review',
      resultLow: 'Try again: the planet’s numbers matter',
      actionTitle: 'Your next gesture',
      action:
        'Pick one concrete gesture today: repair a device, refuse a single-use bottle or share a number with a friend',
      questions: [
        {
          q: 'How much e-waste is generated every year in the world?',
          options: ['62 Mt', '11 Mt', '2,700 Mt', '6 Mt'],
          answer: 0,
          note: 'About 62 million tonnes every year.',
          source: 'Global E-waste Monitor 2024 · UN',
        },
        {
          q: 'How much water does a single cotton T-shirt take?',
          options: ['270 L', '2,700 L', '27,000 L', '27 L'],
          answer: 1,
          note: 'About 2,700 litres: over three and a half years of drinking water, at 2 litres a day.',
          source: 'WWF',
        },
        {
          q: 'How much plastic enters the oceans every year?',
          options: ['1 Mt', '62 Mt', '11 Mt', '110 Mt'],
          answer: 2,
          note: 'About 11 million tonnes every year.',
          source: 'UNEP',
        },
        {
          q: 'Which share of e-waste is collected and properly recycled?',
          options: ['5%', '50%', '85%', '22.3%'],
          answer: 3,
          note: 'A little more than one fifth: the rest is lost.',
          source: 'Global E-waste Monitor 2024 · UN',
        },
        {
          q: 'What percentage of marine litter is plastic?',
          options: ['9%', '85%', '40%', '60%'],
          answer: 1,
          note: '85% of marine litter is plastic; only 9% of plastic is recycled.',
          source: 'UNEP',
        },
      ],
    },
    intro: {
      label: 'Earth OS intro',
      skip: 'Skip intro',
      mono: 'No Reset for Earth',
      audioOff: 'Sound off · enable',
      tapSound: 'Tap for sound',
      gateStart: 'Start the experience',
      gateRestart: 'Restart the experience',
      gateNoAudio: 'Enter without sound',
    },
  },
}
