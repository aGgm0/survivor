// Apparences des persos (0.5.1) : une recoloration (A) et un sprite amélioré (B) par perso, faits
// à partir des héros du pack 0x72 (CC0). Aucun import : la planche skins-preview.html s'en sert
// dans le navigateur, et le script de l'atlas s'en servira une fois les apparences choisies.
//
// Sprite amélioré = le héros repeint + des pièces en pixels (`back` derrière lui, `front` devant),
// placées sur sa 1re image de repos ; sur les autres, elles suivent le mouvement de sa tête.

/** Le héros (16 × 28) est posé dans une image plus grande : ailes, bâton et cornes dépassent. */
export const SKIN_W = 28;
export const SKIN_H = 36;
const HERO_W = 16;
const HERO_H = 28;
const OX = 6;
const OY = 8;

const INK = '222222';
const COLORS = {
  a: INK,
  w: 'fdf7ed',
  l: 'd3bfa9',
  y: 'facb3e',
  o: 'ee8e2e',
  r: 'da4e38',
  R: '9f294e',
  D: '62232f',
  c: '72d6ce',
  b: '5698cc',
  B: '5956bd',
  i: '3b3a78',
  v: '8a63d2',
  V: '5f2d56',
  g: '4ba747',
  G: '3d734f',
  s: '7b8994',
  S: '4a5568',
  t: 'b58057',
  T: '8a503e',
};

const column = (letter, n) => Array.from({ length: n }, () => letter);

/**
 * `frames` : images (0 à 3) où la pièce est là ; `bob` : décalage vertical par image.
 * `inside` : dessinée sur le héros, sans contour ; `joined` : soudée à lui (contour dehors seulement).
 */
export const SKINS = [
  {
    id: 'arcanist',
    name: 'Arcaniste',
    y: 164,
    today: {},
    recolor: { name: 'Robe émeraude', map: { '5698cc': '4ba747', '5956bd': '3d734f' } },
    upgrade: {
      name: 'Archimage',
      sub: 'robe de nuit, étoile, bâton de cristal',
      map: { '5698cc': '3b3a78', '5956bd': '272550' },
      front: [
        { x: 8, y: 12, rows: ['y'], inside: true },
        { x: 7, y: 13, rows: ['yyy'], inside: true },
        { x: 8, y: 14, rows: ['y'], inside: true },
        { x: 4, y: 15, rows: ['ooyyyyyyyy'], inside: true },
        { x: 16, y: 11, rows: ['yty', ...column('.T.', 15)] },
        { x: 16, y: 7, rows: ['.c.', 'cwc', 'ccb', '.b.'], frames: [0, 1] },
        { x: 16, y: 7, rows: ['.w.', 'wwc', 'cwc', '.c.'], frames: [2, 3] },
      ],
    },
  },
  {
    id: 'pyromancer',
    name: 'Pyromancien',
    y: 132,
    today: { '5698cc': 'da4e38', '5956bd': '9f294e' },
    recolor: { name: 'Flamme bleue', map: { '5698cc': '72d6ce', '5956bd': '417089' } },
    upgrade: {
      name: 'Phénix',
      sub: 'ailes de feu, chapeau en flammes',
      map: { '5698cc': '9f294e', '5956bd': '62232f', fdf7ed: 'facb3e', d3bfa9: 'ee8e2e' },
      back: [
        {
          x: -5,
          y: 11,
          mirror: 6.5,
          frames: [0, 1],
          rows: [
            'r.....',
            'ro....',
            'roo.r.',
            'royo.r',
            '.royoo',
            'rroyyo',
            '.rooyy',
            '..rooy',
            'r..roo',
            '.r..rr',
          ],
        },
        {
          x: -5,
          y: 10,
          mirror: 6.5,
          frames: [2, 3],
          rows: [
            '.r....',
            '.ro...',
            'r.oo..',
            'roooy.',
            'rroyyo',
            '.rroyy',
            'r.rooy',
            '.r.roo',
            '...rro',
            '..r..r',
          ],
        },
      ],
      front: [
        {
          x: 1,
          y: 5,
          joined: true,
          rows: ['..y.', '.yo.', 'oyyo', 'rwyo', 'ryor'],
          frames: [0, 2],
        },
        {
          x: 1,
          y: 5,
          joined: true,
          rows: ['.o..', '.oy.', 'oyyr', 'oywo', 'royr'],
          frames: [1, 3],
        },
        { x: 2, y: 14, rows: ['yoyyoyyoyyo'], inside: true },
      ],
    },
  },
  {
    id: 'runist',
    name: 'Runiste',
    y: 36,
    today: { '4ba747': '8a63d2', '3d734f': '5f2d56', 314152: '3a1c38' },
    recolor: {
      name: 'Tunique dorée',
      map: { '4ba747': 'facb3e', '3d734f': 'ee8e2e', 314152: '8a503e' },
    },
    upgrade: {
      name: 'Archonte',
      sub: 'cheveux d’argent, cape, runes en orbite',
      map: {
        ee8e2e: '7b8994',
        facb3e: 'fdf7ed',
        '4ba747': '3b3a78',
        '3d734f': '272550',
        314152: '72d6ce',
      },
      back: [
        {
          x: -1,
          y: 18,
          rows: ['...vv', '..vvv', '.Vvvv', '.Vvvv', 'VVvvv', 'VVvvv', 'VVvv.', 'V.VV.'],
        },
      ],
      front: [
        { x: 4, y: 7, rows: ['c...c...c', 'cc.cwc.cc', 'yyyyyyyyy'] },
        { x: 8, y: 21, rows: ['c'], inside: true },
        { x: 7, y: 22, rows: ['c.c'], inside: true },
        { x: -4, y: 8, rows: ['c.c', '.w.', 'ccc'], bob: [0, 1, 2, 1], free: true },
        { x: 17, y: 12, rows: ['ccc', 'cw.', 'c.c'], bob: [2, 1, 0, 1], free: true },
        { x: 16, y: 22, rows: ['.c.', 'cwc', '..c'], bob: [0, 1, 2, 1], free: true },
      ],
    },
  },
  {
    id: 'bladeMage',
    name: 'Lame-mage',
    y: 100,
    today: {},
    recolor: {
      name: 'Armure d’or',
      map: { '72d6ce': 'facb3e', 417089: '8a503e', da4e38: '5956bd', ee8e2e: '5698cc' },
    },
    upgrade: {
      name: 'Chevalier noir',
      sub: 'regard ardent, grande cape déchirée, cotte dorée',
      map: {
        '72d6ce': '4a4a66',
        fdf7ed: '8f8fb4',
        417089: 'da4e38',
        da4e38: '5956bd',
        ee8e2e: '72d6ce',
      },
      back: [
        {
          x: -4,
          y: 16,
          rows: [
            '......rrr',
            '.....rrrr',
            '....Rrrrr',
            '...RRrrrr',
            '..RRrrRrr',
            '..RRrrRrr',
            '.RRrrRRrr',
            '.RRrrRRrr',
            'RRRrRRrrr',
            'RR.RR.Rrr',
            'R...R..R.',
          ],
        },
      ],
      front: [
        { x: 8, y: 17, rows: ['y.y'], inside: true },
        { x: 4, y: 21, rows: ['yyyoyyyy'], inside: true },
      ],
    },
  },
  {
    id: 'archer',
    name: 'Archère',
    y: 4,
    today: {},
    recolor: {
      name: 'Rouge et argent',
      map: { '4ba747': 'da4e38', '3d734f': '9f294e', ee8e2e: '7b8994', facb3e: 'fdf7ed' },
    },
    upgrade: {
      name: 'Ombre des bois',
      sub: 'capuche, bois de cerf, cape de feuilles',
      map: {
        ee8e2e: '27453a',
        facb3e: '3d734f',
        da4e38: '27453a',
        '4ba747': 'b58057',
        '3d734f': '8a503e',
        '5698cc': '72d6ce',
      },
      back: [
        {
          x: -3,
          y: 17,
          rows: [
            '.....gg',
            '...ggGg',
            '..gGggG',
            '.gGggGg',
            '.ggGggG',
            'gGggGgg',
            'gg.gG.g',
            'g...g..',
          ],
        },
      ],
      front: [
        {
          x: 2,
          y: 8,
          rows: ['l..l....l..l', 'lt.l....l.tl', '.ltt....ttl.', '..tt....tt..', '...T....T...'],
          joined: true,
        },
        { x: 7, y: 21, rows: ['yy'], inside: true },
      ],
    },
  },
  {
    id: 'berserker',
    name: 'Berserker',
    y: 292,
    today: {},
    recolor: { name: 'Barbe de glace', map: { da4e38: '5698cc', e46e33: '72d6ce' } },
    upgrade: {
      name: 'Jarl',
      sub: 'casque à cornes, manteau de fourrure, peinture de guerre',
      map: { '7b8994': '62232f', '775c55': '4a5568' },
      back: [
        {
          x: -2,
          y: 18,
          rows: ['...lww', '..lwwl', '.lwlww', '.wwlwl', 'lwlwwl', 'llwlwl', '.ll.ll'],
        },
      ],
      front: [
        { x: 4, y: 11, rows: ['.wsssssS.', 'wssssssSS', 'wsssssSSS', 'yyoyyoyyo'] },
        { x: -1, y: 5, rows: ['w....', 'wl...', 'wwl..', '.wwl.', '.lwwl', '..lww', '...ll'] },
        { x: 13, y: 6, rows: ['...w', '..lw', '..ww', '.lww', 'lwwl', 'wwl.', 'll..'] },
        { x: 11, y: 20, rows: ['bb'], inside: true },
        { x: 6, y: 20, rows: ['bb'], inside: true },
        { x: 8, y: 24, rows: ['yy'], inside: true },
      ],
    },
  },
  {
    id: 'trapper',
    name: 'Piégeuse',
    y: 196,
    today: {},
    recolor: {
      name: 'Écailles violettes',
      map: { '49a790': '8a63d2', 417089: '5f2d56', '9f294e': 'ee8e2e', da4e38: 'facb3e' },
    },
    upgrade: {
      name: 'Reine des ronces',
      sub: 'grande couronne de roses, robe de pétales, traîne de feuilles',
      map: { '49a790': '4ba747', 417089: '3d734f', '62232f': '9f294e', '8f4029': 'da4e38' },
      back: [
        {
          x: -4,
          y: 17,
          rows: [
            '......gg',
            '....gGgg',
            '..gGggGg',
            '.gGggGgg',
            'gGggGggG',
            'ggGggGgg',
            '.g.gg.gg',
          ],
        },
      ],
      front: [
        {
          x: 2,
          y: 8,
          rows: ['.....rr.....', 'y..rrRRrr..y', 'GrrgrRRrgrrG', 'grRGgrrgGRrg', 'GggGgGGgGggG'],
          joined: true,
        },
        {
          x: 2,
          y: 22,
          rows: ['.rrRrrRrrR.', 'rrRrrRrrRrr', 'rRrrRrrRrrR', 'R.rR.rR.rR.'],
          joined: true,
        },
      ],
    },
  },
  {
    id: 'stormcaller',
    name: 'Tempêtiste',
    y: 228,
    today: { '4ba747': '5698cc', '3d734f': '5956bd' },
    recolor: { name: 'Écailles d’or', map: { '4ba747': 'facb3e', '3d734f': 'ee8e2e' } },
    upgrade: {
      name: 'Dragon d’orage',
      sub: 'ailes, cornes d’or',
      map: {
        '4ba747': '5956bd',
        '3d734f': '3b3a78',
        314152: 'facb3e',
        d3bfa9: '72d6ce',
        '775c55': 'facb3e',
        '483b3a': 'ee8e2e',
      },
      back: [
        {
          x: -5,
          y: 10,
          mirror: 7,
          rows: [
            'i......',
            'ii.....',
            'ibi....',
            'ibbi...',
            'ibcbi..',
            'ibccbi.',
            'ibcbbii',
            'ib.ibbi',
            'i...ibi',
            '.....ii',
          ],
        },
      ],
      front: [
        { x: 2, y: 8, rows: ['y....y', 'yo...yo', 'yo...yo', 'yo...yo', 'oo...oo'], joined: true },
      ],
    },
  },
];

const at = (x, y, w) => (y * w + x) * 4;

function hexAt(data, i) {
  return [data[i], data[i + 1], data[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
}

function setPixel(image, x, y, color) {
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) return;
  const i = at(x, y, image.width);
  for (let k = 0; k < 3; k++) image.data[i + k] = parseInt(color.slice(k * 2, k * 2 + 2), 16);
  image.data[i + 3] = 255;
}

const isFilled = (image, x, y) =>
  x >= 0 &&
  y >= 0 &&
  x < image.width &&
  y < image.height &&
  image.data[at(x, y, image.width) + 3] > 0;

/** De combien la tête a bougé depuis la 1re image : le décalage où le plus de pixels coïncident. */
function headShift(first, frame) {
  let best = { dx: 0, dy: 0, score: -1 };
  for (let dy = -7; dy <= 7; dy++)
    for (let dx = -2; dx <= 2; dx++) {
      let score = 0;
      for (let y = 7; y < 21; y++)
        for (let x = 0; x < HERO_W; x++) {
          const tx = x + dx;
          const ty = y + dy;
          if (!isFilled(first, x, y) || !isFilled(frame, tx, ty)) continue;
          if (hexAt(first.data, at(x, y, HERO_W)) === hexAt(frame.data, at(tx, ty, HERO_W)))
            score++;
        }
      if (score > best.score) best = { dx, dy, score };
    }
  return best;
}

/** Pixels d'une pièce, dans l'image finale : [x, y, couleur]. */
function pixelsOf(part, n, shift) {
  const k = n % 4;
  if (part.frames && !part.frames.includes(k)) return [];
  const dx = part.free ? 0 : shift.dx;
  const dy = (part.free ? 0 : shift.dy) + (part.bob?.[k] ?? 0);
  const out = [];
  part.rows.forEach((row, r) => {
    [...row].forEach((letter, c) => {
      const color = COLORS[letter];
      if (!color) return;
      const x = part.x + c;
      const y = OY + part.y + r + dy;
      out.push([OX + x + dx, y, color]);
      if (part.mirror !== undefined) out.push([OX + 2 * part.mirror - x + dx, y, color]);
    });
  });
  return out;
}

function drawPart(image, pixels, outlined, over) {
  // Contour d'un pixel, comme tout le pack. Devant le héros, il le recouvre aussi.
  if (outlined)
    for (const [x, y] of pixels)
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        if (over || !isFilled(image, x + dx, y + dy)) setPixel(image, x + dx, y + dy, INK);
  for (const [x, y, color] of pixels) setPixel(image, x, y, color);
}

/** Image `n` (0 à 3 au repos, 4 à 7 en course) : { width, height, data }. `heroes` : les 8 du pack. */
export function skinFrame(heroes, look, n) {
  const image = { width: SKIN_W, height: SKIN_H, data: new Uint8ClampedArray(SKIN_W * SKIN_H * 4) };
  const hero = heroes[n];
  const shift = headShift(heroes[0], hero);
  for (const part of look.back ?? []) drawPart(image, pixelsOf(part, n, shift), true, false);
  for (let y = 0; y < HERO_H; y++)
    for (let x = 0; x < HERO_W; x++) {
      if (!isFilled(hero, x, y)) continue;
      const hex = hexAt(hero.data, at(x, y, HERO_W));
      setPixel(image, OX + x, OY + y, look.map[hex] ?? hex);
    }
  for (const part of look.front ?? [])
    drawPart(image, pixelsOf(part, n, shift), !part.inside, !part.inside && !part.joined);
  return image;
}
