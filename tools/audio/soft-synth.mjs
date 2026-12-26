/* global console */
// Synthé doux des bruitages d'armes : `node tools/audio/soft-synth.mjs`.
// build-sfx.mjs imite les vieilles consoles : bruit à valeurs fixes, ondes brutes, rien n'est
// filtré. Pour des coups entendus des centaines de fois par minute, c'est vite pénible. Ici :
//   mode   un corps qui résonne (bois, pierre, verre) : chaque partiel a sa hauteur et sa durée, les
//          aigus s'éteignent les premiers, comme dans la vraie vie ;
//   air    du bruit passé dans un filtre dont l'ouverture bouge : souffle, sable, grondement ;
//   room   un peu de pièce autour du son, pour qu'il se fonde au lieu de claquer.
// Toutes les attaques sont arrondies et la force est réglée sur le ressenti (RMS), pas sur la crête :
// les 3 styles d'un même son se comparent à volume égal.
// Chaque style va dans tools/audio/styles/<style>/ (écoute : tools/ui/mutations-preview.html), et
// celui de CHOSEN est copié dans le jeu. Sons créés par nous : CC0.
import { Buffer } from 'node:buffer';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const GAME_DIR = join(HERE, '..', '..', 'public', 'assets', 'audio', 'sfx');
const RATE = 44100;
/** Style mis dans le jeu */
const CHOSEN = 'matte';
/** Force visée (RMS de la partie la plus forte) et crête à ne jamais dépasser */
const LOUDNESS = 0.2;
const PEAK = 0.85;

/** Corps qui résonne. `partials` : [rapport de hauteur, volume, part de la durée] */
const mode = (freq, dur, vol, partials, extra = {}) => ({ freq, dur, vol, partials, ...extra });
/** Bruit filtré : ouverture du filtre de `from` à `to` (Hz), montée `attack` (s) */
const air = (from, to, dur, vol, extra = {}) => ({ from, to, dur, vol, ...extra });

/** Faisceau : onde riche en harmoniques, adoucie au-dessus de `cutoff` Hz, qui glisse de `from` à `to` */
const ray = (from, to, dur, vol, extra = {}) => ({ kind: 'ray', from, to, dur, vol, ...extra });

const SKIN = [
  [1, 1, 1],
  [1.6, 0.25, 0.5],
];
const WOOD = [
  [1, 1, 1],
  [2.76, 0.18, 0.35],
  [5.4, 0.04, 0.15],
];
const GLASS = [
  [1, 1, 1],
  [2.01, 0.3, 0.7],
  [3.02, 0.08, 0.4],
];

/** @type {Record<string, Record<string, { layers: object[], room?: number }>>} */
const STYLES = {
  // Feutré : des coups sourds, presque sans note
  matte: {
    'orb-hit': { layers: [mode(185, 0.09, 1, SKIN), air(900, 250, 0.05, 0.25)] },
    'planet-hit': { layers: [mode(112, 0.17, 1, SKIN), air(500, 150, 0.09, 0.3)] },
    'moon-crash': { layers: [mode(82, 0.34, 1, SKIN), air(700, 120, 0.3, 0.5)], room: 0.15 },
    'rune-belt': { layers: [air(180, 700, 0.8, 1, { attack: 0.35 })], room: 0.2 },
    'quake-boom': {
      layers: [mode(62, 0.6, 1, SKIN, { drop: 0.35 }), air(420, 90, 0.7, 0.7, { attack: 0.02 })],
      room: 0.2,
    },
    'cataclysm-wave': {
      layers: [mode(74, 0.45, 1, SKIN, { drop: 0.3 }), air(600, 120, 0.5, 0.6)],
      room: 0.2,
    },
    'rift-open': {
      layers: [
        mode(58, 0.6, 1, SKIN, { drop: 0.3 }),
        air(260, 480, 0.9, 0.8, { attack: 0.12 }),
        air(900, 300, 0.12, 0.35, { at: 0.14 }),
        air(750, 260, 0.12, 0.3, { at: 0.33 }),
      ],
      room: 0.2,
    },
    'rift-close': {
      layers: [mode(70, 0.4, 1, SKIN, { drop: 0.3, at: 0.1 }), air(300, 120, 0.4, 0.5)],
      room: 0.15,
    },
  },
  // Bois : petites percussions accordées entre elles (ré, fa, la), chaudes et brèves
  wood: {
    'orb-hit': { layers: [mode(293.7, 0.13, 1, WOOD), air(800, 300, 0.03, 0.12)] },
    'planet-hit': { layers: [mode(146.8, 0.24, 1, WOOD), air(500, 200, 0.05, 0.15)] },
    'moon-crash': {
      layers: [mode(110, 0.4, 1, WOOD), mode(73.4, 0.5, 0.8, SKIN), air(600, 150, 0.2, 0.25)],
      room: 0.2,
    },
    'rune-belt': {
      layers: [
        mode(146.8, 0.5, 0.8, WOOD),
        mode(220, 0.5, 0.7, WOOD, { at: 0.11 }),
        mode(293.7, 0.5, 0.6, WOOD, { at: 0.22 }),
        mode(349.2, 0.6, 0.5, WOOD, { at: 0.33 }),
      ],
      room: 0.3,
    },
    'quake-boom': {
      layers: [
        mode(73.4, 0.7, 1, SKIN, { drop: 0.2 }),
        mode(110, 0.4, 0.4, WOOD),
        air(350, 90, 0.5, 0.4),
      ],
      room: 0.3,
    },
    'cataclysm-wave': {
      layers: [mode(87.3, 0.5, 1, SKIN, { drop: 0.15 }), mode(174.6, 0.4, 0.4, WOOD)],
      room: 0.3,
    },
    'rift-open': {
      layers: [
        mode(73.4, 0.6, 1, SKIN, { drop: 0.2 }),
        mode(146.8, 0.2, 0.4, WOOD, { at: 0.13 }),
        mode(130.8, 0.2, 0.35, WOOD, { at: 0.27 }),
        mode(110, 0.25, 0.3, WOOD, { at: 0.44 }),
        air(300, 120, 0.8, 0.35, { attack: 0.06 }),
      ],
      room: 0.25,
    },
    'rift-close': {
      layers: [mode(110, 0.25, 0.6, WOOD), mode(73.4, 0.45, 1, SKIN, { at: 0.12 })],
      room: 0.2,
    },
  },
  // Magique : verre doux et souffle, avec plus de pièce autour
  magic: {
    'orb-hit': { layers: [mode(392, 0.22, 1, GLASS, { attack: 0.012 })], room: 0.3 },
    'planet-hit': {
      layers: [mode(196, 0.32, 1, GLASS, { attack: 0.01 }), mode(98, 0.22, 0.7, SKIN)],
      room: 0.3,
    },
    'moon-crash': {
      layers: [mode(98, 0.45, 1, SKIN), mode(293.7, 0.6, 0.4, GLASS), air(500, 160, 0.4, 0.4)],
      room: 0.45,
    },
    'rune-belt': {
      layers: [
        mode(196, 0.9, 0.7, GLASS, { attack: 0.12 }),
        mode(293.7, 0.9, 0.6, GLASS, { attack: 0.12, at: 0.14 }),
        mode(392, 0.9, 0.5, GLASS, { attack: 0.12, at: 0.28 }),
        air(300, 900, 0.9, 0.3, { attack: 0.4 }),
      ],
      room: 0.5,
    },
    'quake-boom': {
      layers: [
        mode(65.4, 0.7, 1, SKIN, { drop: 0.25 }),
        mode(196, 0.8, 0.25, GLASS, { attack: 0.03 }),
        air(400, 100, 0.6, 0.5),
      ],
      room: 0.4,
    },
    'cataclysm-wave': {
      layers: [
        mode(82.4, 0.5, 1, SKIN, { drop: 0.2 }),
        mode(246.9, 0.7, 0.35, GLASS, { attack: 0.03 }),
      ],
      room: 0.45,
    },
    'rift-open': {
      layers: [
        mode(61.7, 0.7, 1, SKIN, { drop: 0.25 }),
        mode(155.6, 0.9, 0.3, GLASS, { attack: 0.08 }),
        air(250, 700, 1, 0.5, { attack: 0.2 }),
      ],
      room: 0.4,
    },
    'rift-close': {
      layers: [
        mode(77.8, 0.45, 1, SKIN, { drop: 0.2, at: 0.1 }),
        mode(155.6, 0.5, 0.3, GLASS, { attack: 0.03 }),
      ],
      room: 0.35,
    },
  },
};

// Sorts du Prince des démons (0.6.3), un seul style. `length` : durée exacte, en s ; une annonce dure
// son `windup` (data/abyss.ts), testé dans tests/princeSounds.test.ts.
const METAL = [
  [1, 1, 1],
  [2.32, 0.5, 0.7],
  [4.25, 0.2, 0.4],
];
const PRINCE = {
  // Harpon : la chaîne tourne de plus en plus vite, puis part et mord
  'prince-harpoon': {
    layers: [
      air(250, 1300, 0.9, 0.7, { attack: 0.4 }),
      ...[0, 0.17, 0.31, 0.42, 0.5, 0.56].map((at) => mode(330, 0.09, 0.6, METAL, { at })),
    ],
    length: 0.6,
  },
  'prince-hook': {
    layers: [
      air(2200, 300, 0.2, 0.8),
      mode(150, 0.3, 1, METAL, { at: 0.03 }),
      mode(75, 0.25, 1, SKIN),
    ],
    room: 0.15,
  },
  // Mur : il se lève, puis roule sur l'île
  'prince-wall': {
    layers: [air(120, 700, 1.4, 1, { attack: 0.8 }), mode(55, 0.9, 0.5, SKIN, { attack: 0.4 })],
    length: 1,
  },
  'prince-sweep': { layers: [air(800, 160, 3, 1, { attack: 0.15 })], room: 0.2 },
  // Faux : deux notes graves qui se frottent, puis des lames qui tournent
  'prince-scythes': {
    layers: [
      mode(98, 1.2, 0.8, METAL, { attack: 0.5 }),
      mode(104, 1.2, 0.8, METAL, { attack: 0.5 }),
      air(200, 900, 1.3, 0.5, { attack: 0.7 }),
    ],
    length: 0.9,
  },
  'prince-spin': {
    layers: [0, 0.57, 1.14, 1.71, 2.28, 2.85, 3.42].map((at) =>
      air(300, 1100, 0.6, 0.9, { at, attack: 0.3 }),
    ),
    room: 0.15,
    length: 4,
  },
  // Reflets : un verre qui chante, puis casse
  'prince-mirrors': {
    layers: [
      mode(311, 1.4, 0.7, GLASS, { attack: 0.4 }),
      mode(330, 1.4, 0.6, GLASS, { attack: 0.6 }),
      mode(155, 1.4, 0.6, GLASS, { attack: 0.3 }),
    ],
    room: 0.3,
    length: 1.1,
  },
  'prince-shatter': {
    layers: [
      mode(90, 0.3, 1, SKIN),
      air(3000, 700, 0.25, 0.7),
      ...[740, 988, 622, 830, 554].map((f, i) => mode(f, 0.3, 0.3, GLASS, { at: 0.03 + i * 0.05 })),
    ],
    room: 0.3,
  },
  // Trou noir : annonce et aspiration d'un seul tenant (0,8 + 3 s), qui enfle jusqu'au choc
  'prince-hole': {
    layers: [
      air(90, 900, 6, 1, { attack: 3.6 }),
      mode(49, 6, 0.7, SKIN, { attack: 2.5 }),
      mode(52, 6, 0.7, SKIN, { attack: 3 }),
    ],
    length: 3.8,
  },
  'prince-implode': {
    layers: [mode(48, 0.9, 1, SKIN, { drop: 0.6 }), air(1500, 80, 1, 0.8, { attack: 0.01 })],
    room: 0.35,
  },
  // Il se relève (2,5 s) : le cœur repart, de plus en plus vite, sous un souffle qui monte
  'prince-rebirth': {
    layers: [
      ...[0, 0.18, 0.75, 0.93, 1.35, 1.5, 1.82, 1.95, 2.2, 2.32].map((at, i) =>
        mode(i % 2 ? 58 : 66, 0.22, 1, SKIN, { at, drop: 0.3 }),
      ),
      air(110, 1100, 4, 0.7, { attack: 2.4 }),
    ],
    length: 2.5,
  },
  // Jugement : une cloche grave, puis le feu tombe
  'prince-judgment': {
    layers: [mode(131, 1.6, 1, METAL, { attack: 0.02 }), air(150, 800, 1.6, 0.5, { attack: 0.9 })],
    room: 0.25,
    length: 1.1,
  },
  'prince-smite': {
    layers: [mode(62, 0.5, 1, SKIN, { drop: 0.4 }), air(1800, 200, 0.7, 0.9, { attack: 0.01 })],
    room: 0.2,
  },
};

// Armes rares (2026-12-26), un seul style, tout en grave et en souffle : on les entend sans arrêt.
// Rayon prismatique = faisceau électrique qui bourdonne ; Faux des âmes = lame lourde et voix sourdes.
const RARE = {
  // `-hum` : boucles sans raccord (HUMS), tenues tant que le rayon brûle. L'allumage monte
  // jusqu'à la note de la boucle.
  'beam-lock': { layers: [ray(70, 147, 0.4, 1, { attack: 0.06 })], room: 0.15 },
  'prism-lock': {
    layers: [147, 185, 220].map((f, i) =>
      ray(f * 0.5, f, 0.4, 0.8, { at: i * 0.08, attack: 0.05 }),
    ),
    room: 0.2,
  },
  'aurora-lock': {
    layers: [110, 147, 185, 220].map((f, i) =>
      ray(f * 0.5, f, 0.8, 0.7, { at: i * 0.1, attack: 0.15 }),
    ),
    room: 0.4,
  },
  'focus-lock': {
    layers: [ray(30, 74, 0.7, 1, { attack: 0.3 }), ray(60, 148, 0.7, 0.4, { attack: 0.35 })],
    room: 0.15,
  },
  // Zénith : le faisceau plonge et frappe
  zenith: {
    layers: [
      ray(620, 55, 0.6, 1, { attack: 0.01, cutoff: 1200 }),
      mode(55, 0.8, 1, SKIN, { drop: 0.6, at: 0.08 }),
    ],
    room: 0.3,
  },
  'light-burst': {
    layers: [ray(330, 147, 0.22, 1, { attack: 0.01 }), mode(147, 0.25, 0.5, GLASS)],
    room: 0.25,
  },
  // Faux : la lame fend l'air, avec le poids du métal derrière
  'scythe-swing': {
    layers: [air(220, 900, 0.32, 1, { attack: 0.12 }), mode(110, 0.28, 0.35, METAL, { at: 0.08 })],
    room: 0.1,
  },
  'soul-hit': { layers: [air(600, 200, 0.12, 1, { attack: 0.015 }), mode(139, 0.1, 0.6, SKIN)] },
  // Une âme : une voix sourde, deux notes presque pareilles qui flottent
  'soul-free': {
    layers: [
      mode(208, 0.45, 0.8, SKIN, { attack: 0.12 }),
      mode(215, 0.45, 0.7, SKIN, { attack: 0.15 }),
      air(300, 700, 0.4, 0.5, { attack: 0.15 }),
    ],
    room: 0.35,
  },
  // Légion : elles sont plusieurs
  'legion-rise': {
    layers: [
      ...[165, 171, 196, 203, 233].map((f, i) =>
        mode(f, 0.6, 0.7, SKIN, { at: i * 0.04, attack: 0.14 }),
      ),
      air(250, 700, 0.5, 0.6, { attack: 0.2 }),
    ],
    room: 0.4,
  },
  // Armée des morts : un chœur grave, et le pas d'une troupe
  'army-rise': {
    layers: [
      ...[98, 101, 147, 151].map((f) => mode(f, 0.9, 0.7, SKIN, { attack: 0.22 })),
      ...[0, 0.17, 0.34].map((at) => mode(65, 0.16, 0.8, SKIN, { at, drop: 0.3 })),
      air(180, 450, 0.8, 0.4, { attack: 0.3 }),
    ],
    room: 0.4,
  },
  'soul-burst': {
    layers: [mode(87, 0.3, 1, SKIN, { drop: 0.5 }), air(650, 130, 0.3, 0.8)],
    room: 0.2,
  },
  // La Faucheuse : une cloche fêlée, une lame immense, puis le choc
  reaper: {
    layers: [
      air(130, 900, 0.7, 1, { attack: 0.28 }),
      mode(98, 1.3, 0.8, METAL, { attack: 0.02 }),
      mode(103, 1.2, 0.5, METAL, { attack: 0.02 }),
      mode(49, 0.8, 1, SKIN, { at: 0.26, drop: 0.5 }),
    ],
    room: 0.35,
  },
};

/** Boucles des rayons : notes (Hz, multiples de 0,5 pour boucler), adoucissement, vibration (Hz, force) */
const HUMS = {
  'beam-hum': { notes: [147, 147.5, 220.5], cutoff: 750, shake: [9, 0.12] },
  'prism-hum': { notes: [147, 147.5, 185, 220, 220.5], cutoff: 700, shake: [7, 0.12] },
  'aurora-hum': { notes: [110, 110.5, 147, 185, 220, 220.5], cutoff: 650, shake: [2.5, 0.22] },
  'focus-hum': { notes: [73.5, 74, 147, 148], cutoff: 650, shake: [14, 0.2] },
};
/** s : durée d'une boucle, un nombre entier de périodes pour toutes les notes */
const LOOP = 2;

function makeRandom(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Montée en demi-cosinus : aucun clic, même très courte */
const rise = (t, attack) => (t >= attack ? 1 : 0.5 - 0.5 * Math.cos((Math.PI * t) / attack));

/** `drop` : part de la hauteur perdue au début (peau d'un gros tambour) */
function addMode(out, layer) {
  const { freq, dur, vol, partials, at = 0, attack = 0.005, drop = 0 } = layer;
  for (const [ratio, amount, life] of partials) {
    let phase = 0;
    for (let i = 0; i < dur * 1.5 * RATE; i++) {
      const t = i / RATE;
      phase += (2 * Math.PI * freq * ratio * (1 + drop * Math.exp(-t * 22))) / RATE;
      const fall = Math.exp((-5 * t) / (dur * life));
      out[Math.floor(at * RATE) + i] += Math.sin(phase) * vol * amount * rise(t, attack) * fall;
    }
  }
}

const soften = (freq, cutoff) => 1 / (1 + (freq / cutoff) ** 2);

function addRay(out, layer) {
  const { from, to, dur, vol, at = 0, attack = 0.02, cutoff = 750 } = layer;
  const phases = new Float64Array(2);
  for (let i = 0; i < dur * RATE; i++) {
    const t = i / RATE;
    // Le plus gros du glissement tout de suite : un allumage, pas une sirène
    const freq = from * (to / from) ** (1 - (1 - t / dur) ** 3);
    let v = 0;
    for (let voice = 0; voice < 2; voice++) {
      phases[voice] += (freq * (1 + voice * 0.004)) / RATE;
      for (let n = 1; n <= 14; n++)
        v += (Math.sin(2 * Math.PI * phases[voice] * n) / n) * soften(freq * n, cutoff);
    }
    const fall = Math.cos((Math.PI / 2) * (t / dur)) ** 2;
    out[Math.floor(at * RATE) + i] += v * vol * rise(t, attack) * fall;
  }
}

/** Boucle parfaite : ni montée ni fondu, chaque note finit exactement là où elle a commencé */
function renderHum({ notes, cutoff, shake: [speed, depth] }) {
  const random = makeRandom(7);
  const out = new Float64Array(LOOP * RATE);
  for (const freq of notes) {
    for (let n = 1; n <= 14; n++) {
      const phase = random();
      const level = soften(freq * n, cutoff) / n;
      for (let i = 0; i < out.length; i++)
        out[i] += Math.sin(2 * Math.PI * ((freq * n * i) / RATE + phase)) * level;
    }
  }
  for (let i = 0; i < out.length; i++)
    out[i] *= 1 - depth * (0.5 + 0.5 * Math.sin((2 * Math.PI * speed * i) / RATE));
  const rms = Math.sqrt(out.reduce((sum, v) => sum + v * v, 0) / out.length);
  const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const gain = Math.min(LOUDNESS / rms, PEAK / peak);
  return out.map((v) => v * gain);
}

function addAir(out, layer, random) {
  const { from, to, dur, vol, at = 0, attack = 0.008 } = layer;
  let low = 0;
  let low2 = 0;
  for (let i = 0; i < dur * RATE; i++) {
    const t = i / RATE;
    const cutoff = from * (to / from) ** (t / dur);
    const k = 1 - Math.exp((-2 * Math.PI * cutoff) / RATE);
    low += k * (random() * 2 - 1 - low); // deux filtres à la suite : −12 dB par octave
    low2 += k * (low - low2);
    const fall = Math.cos((Math.PI / 2) * (t / dur)) ** 2;
    // Un filtre plus fermé laisse passer moins de force : on la rend
    const level = Math.sqrt(4000 / cutoff);
    out[Math.floor(at * RATE) + i] += low2 * level * vol * rise(t, attack) * fall;
  }
}

/** Petite pièce : 4 échos de longueurs différentes, de plus en plus sourds */
function addRoom(dry, amount) {
  const out = Float64Array.from(dry);
  for (const [time, back] of [
    [0.0297, 0.66],
    [0.0371, 0.63],
    [0.0411, 0.6],
    [0.0437, 0.58],
  ]) {
    const line = new Float64Array(Math.round(time * RATE));
    let dull = 0;
    for (let i = 0; i < dry.length; i++) {
      const at = i % line.length;
      const echo = line[at];
      dull += 0.25 * (echo - dull);
      line[at] = dry[i] + dull * back;
      out[i] += echo * amount * 0.35;
    }
  }
  return out;
}

function render({ layers, room = 0, length: cut }) {
  const random = makeRandom(1337);
  const length = Math.max(...layers.map((l) => (l.at ?? 0) + l.dur * (l.partials ? 1.5 : 1)));
  let out = new Float64Array(Math.ceil((length + 0.01 + (room ? 0.35 : 0)) * RATE));
  for (const layer of layers)
    (layer.partials ? addMode : layer.kind === 'ray' ? addRay : addAir)(out, layer, random);
  if (room) out = addRoom(out, room);
  if (cut) out = out.slice(0, Math.round(cut * RATE));
  // Le plus fort des passages de 50 ms donne la force ressentie
  const size = Math.round(0.05 * RATE);
  let loudest = 0;
  for (let start = 0; start < out.length; start += size >> 1) {
    let sum = 0;
    for (let i = start; i < Math.min(out.length, start + size); i++) sum += out[i] ** 2;
    loudest = Math.max(loudest, Math.sqrt(sum / size));
  }
  const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const gain = Math.min(LOUDNESS / loudest, PEAK / peak);
  // Silence de fin coupé, puis fondu
  let end = out.length;
  while (!cut && end > 1 && Math.abs(out[end - 1]) * gain < 0.0015) end--;
  const fade = Math.min(end, Math.round(0.01 * RATE));
  return out.slice(0, end).map((v, i) => v * gain * Math.min(1, (end - i) / fade));
}

function encodeWav(samples) {
  const wav = Buffer.alloc(44 + samples.length * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + samples.length * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // mono
  wav.writeUInt32LE(RATE, 24);
  wav.writeUInt32LE(RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) => wav.writeInt16LE(Math.round(v * 32767), 44 + i * 2));
  return wav;
}

for (const [style, sounds] of Object.entries(STYLES)) {
  const dir = join(HERE, 'styles', style);
  mkdirSync(dir, { recursive: true });
  for (const [name, recipe] of Object.entries(sounds)) {
    const samples = render(recipe);
    const wav = encodeWav(samples);
    writeFileSync(join(dir, `${name}.wav`), wav);
    if (style === CHOSEN) writeFileSync(join(GAME_DIR, `${name}.wav`), wav);
    const peak = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    console.log(
      `${style.padEnd(6)} ${name.padEnd(15)} ${(samples.length / RATE).toFixed(2)} s  crête ${peak.toFixed(2)}`,
    );
  }
}

for (const [name, recipe] of Object.entries({ ...PRINCE, ...RARE })) {
  writeFileSync(join(GAME_DIR, `${name}.wav`), encodeWav(render(recipe)));
}

for (const [name, hum] of Object.entries(HUMS)) {
  writeFileSync(join(GAME_DIR, `${name}.wav`), encodeWav(renderHum(hum)));
}
