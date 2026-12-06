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
