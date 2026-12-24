// Icônes dessinées en pixels pour le jeu (là où le pack Raven n'avait rien qui convienne), au
// même format que les icônes du pack (16 × 16). Écrites en PNG par copy-raven.mjs à côté des
// autres (public/assets/ui/raven/<id>.png) ; montrées sur tools/ui/enchant-super-icons-preview.html.
// Une lettre = une couleur de la palette, « . » = transparent.
import { Buffer } from 'node:buffer';

export const CUSTOM_ICONS = {
  // Écho (enchantement du Duplicateur) : un coup et son double, en violet pâle derrière
  'enchant-echo': {
    palette: { k: '#1a1220', a: '#f2ecff', b: '#b08cff', c: '#5a3d8f' },
    rows: [
      '.............cc.',
      '............cbc.',
      '...........cbc..',
      '..........cbc.kk',
      '.........cbc.kak',
      '........cbc.kabk',
      '.......cbc.kabk.',
      '......cbc.kabk..',
      '.....cbc.kabk...',
      '....cbc.kabk....',
      '...ccc.kabk.....',
      '......kabk......',
      '.....kabk.......',
      '....kabk........',
      '...kaak.........',
      '...kkk..........',
    ],
  },
  // Système solaire (super mutation des Orbes géants) : orbe violet, 2 lunes dorées et l'orbite
  'super-giantOrbs': {
    palette: {
      k: '#1a1220',
      v: '#8a4fd8',
      V: '#d2b0ff',
      l: '#4e2590',
      y: '#ffd54f',
      Y: '#fff6c2',
      o: '#5e5878',
    },
    rows: [
      '..........kkk...',
      '.........kYyyk..',
      '....oooo.kyyyk..',
      '..oo.....okkk...',
      '.o....kkkk..o...',
      '.o..kkVVvvkk.o..',
      'o..kVVvvvvlk..o.',
      'o..kVvvvvvlk..o.',
      'o..kvvvvvllk..o.',
      '.o.kvvvvlllk.o..',
      '.o..kkllllkk.o..',
      '..kkk.kkkk..o...',
      '.kYyyk....oo....',
      '.kyyyk.ooo......',
      '.kyyyk..........',
      '..kkk...........',
    ],
  },
  // Revue des icônes du 2026-12-24 : celles qu’on confondait avec une autre
  // Aura de givre : flocon (la comète du Trait arcanique avant)
  frostAura: {
    palette: { k: '#12213f', w: '#ffffff', a: '#a8e4ff', b: '#4aa3f0' },
    rows: [
      '......kbk.......',
      '......kbkk......',
      '.....kabkak.....',
      '.kk.k.kaak.k.kk.',
      'kbbkakkbk.kakbbk',
      '.kkbakkbkkkabkk.',
      '.kaakbbwwbbkaak.',
      '..kk.kwwwwk.kk..',
      '..kkkkwwwakkkk..',
      '.kaabbkwakbbaak.',
      '.kbbakkbk.kabbk.',
      'kbkkakkbk.kakkbk',
      '.k..k.kaak.k..k.',
      '.....kabkak.....',
      '......kbkk......',
      '.......k........',
    ],
  },
  // Trait éclaté : trait qui éclate (l’étoile de la Fournaise avant)
  burstBolt: {
    palette: { k: '#1a1220', w: '#ffffff', p: '#e3b8ff', v: '#a35cf0', d: '#5a2f9c' },
    rows: [
      '................',
      '........k.......',
      '.......kvk......',
      '....kk..k..kk...',
      '...kvvkkvkkvvk..',
      '....kppkwkppk...',
      '...kkkpwwwpk....',
      '..kvvkwwwwwkkk..',
      '...kkpwwwwppvvk.',
      '..k..kwwwppkkk..',
      '.kdkkvkkpkppk...',
      '.kkkvk..k.kvvk..',
      'kdkvkvkkvk.kk...',
      '.kdkdk..k.......',
      'k.kdk...........',
      'dk.k............',
    ],
  },
  // Orbes géants : un gros orbe (le nuage de l’Ogive avant)
  giantOrbs: {
    palette: { k: '#1a1220', w: '#ffffff', p: '#d2b0ff', v: '#8a4fd8', d: '#4e2590' },
    rows: [
      '.......kk.......',
      '....kkkppkkk....',
      '...kpppppvvvk...',
      '..kppwppvvvvvk..',
      '.kppwwpvvvvvvvk.',
      '.kpwwpvvvvvvvvk.',
      '.kpppvvvvvvvvvk.',
      'kpppvvvvvvvvvddk',
      'kppvvvvvvvvvddpk',
      'kppvvvvvvvvddppk',
      '.kpppppvvpppppk.',
      '.kvvvvppppddddk.',
      '..kvvvvvdddddk..',
      '...kvvvdddddk...',
      '....kkkddkkk....',
      '.......kk.......',
    ],
  },
  // Jugement : nuage et foudre (les traits de l’Arc continu avant)
  'super-thunderstorm': {
    palette: { k: '#141824', a: '#c4d0e4', b: '#7f8fb0', d: '#4a5676', y: '#ffd23f', w: '#fff6c2' },
    rows: [
      '.......kkk......',
      '......kaabk.....',
      '...kkkaabbbkkk..',
      '..kabaabbbbaabk.',
      '.kabbabbbbaabbbk',
      '.kbbbbbbbdabbbdk',
      '.kbbbbbbbbbbbbdk',
      '.kddddddkkkdddk.',
      '..kkkkkkyyykkk..',
      '......kyyyk.....',
      '.....kyyywwk....',
      '......kkwyk.....',
      '......kyyk......',
      '......kyk.......',
      '.....kyk........',
      '......k.........',
    ],
  },
  // Gigantisme : un petit et un géant (la flèche de la Taille avant)
  'enchant-giant': {
    palette: { k: '#1a1220', o: '#ff9a4a', s: '#c2562a', g: '#8fdc7a' },
    rows: [
      '................',
      '.........kkk....',
      '........koook...',
      '........koosk...',
      '.......kkoookk..',
      '......koooooook.',
      '.....koooooooook',
      '.....kookoooskok',
      '.....kookoooskok',
      '..k..kookoooskok',
      '.kgk..kkkoooskk.',
      'kgggk..kookoosk.',
      '.kgk...kookkosk.',
      'kgkgk.koookkoook',
      '.k.k...kkk..kkk.',
      '................',
    ],
  },
  // Fléau à trois têtes : le Fléau, avec trois boules violettes
  threeHeads: {
    palette: {
      k: '#1a1220',
      w: '#ffffff',
      b: '#c79bff',
      d: '#7a3fc4',
      s: '#efdcff',
      c: '#c3cbd6',
      h: '#f0975a',
      m: '#d9703c',
      H: '#a34a28',
    },
    rows: [
      '.........kk.....',
      '......kkkcck....',
      '.....khsskkck...',
      '....khssk..kck..',
      '...khmcck..kck..',
      '..khmckkck..ksk.',
      '.khmck.kck.kwbbk',
      'khmHck.kckksbbds',
      'hmHkck.kck.kbddk',
      'kkkkk..kck..ksk.',
      '..ksk...ksk..k..',
      '.kwbbk.kwbbk....',
      'ksbbdsksbbdsk...',
      '.kbddk.kbddk....',
      '..ksk...ksk.....',
      '...k.....k......',
    ],
  },
};

/** Pixels RGBA d'une icône maison : { width, height, data } (format de png.mjs). */
export function customIconImage({ palette, rows }) {
  const width = 16;
  const height = 16;
  const data = Buffer.alloc(width * height * 4);
  rows.forEach((row, y) => {
    if (row.length !== width) throw new Error(`ligne ${y} : ${row.length} pixels au lieu de 16`);
    [...row].forEach((ch, x) => {
      const hex = palette[ch];
      if (!hex) return;
      const o = (y * width + x) * 4;
      data[o] = parseInt(hex.slice(1, 3), 16);
      data[o + 1] = parseInt(hex.slice(3, 5), 16);
      data[o + 2] = parseInt(hex.slice(5, 7), 16);
      data[o + 3] = 255;
    });
  });
  return { width, height, data };
}
