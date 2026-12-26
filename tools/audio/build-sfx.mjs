/* global console */
// Générateur des bruitages rétro : `node tools/audio/build-sfx.mjs`.
// Chaque son est décrit ici par une « recette » (couches d'ondes, glissement de hauteur, enveloppe),
// puis calculé échantillon par échantillon et écrit en WAV dans public/assets/audio/sfx/.
// Aucune dépendance : même principe que sfxr / ChipTone, mais les réglages restent dans le code,
// donc un son se retouche en changeant un chiffre, et tous les sons gardent le même « synthé ».
// Sons créés par nous : CC0, comme le reste de ce qu'on génère.
import { Buffer } from 'node:buffer';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT_DIR = join(ROOT, 'public', 'assets', 'audio', 'sfx');

const SAMPLE_RATE = 44100;
/** Crête maximale de chaque fichier : −1 dB, pour ne jamais saturer. */
const PEAK_DB = -1;
/** Fondu de fin (s) : couper une onde en plein milieu fait un « clic ». */
const END_FADE = 0.004;
/** Graine fixe : relancer le script redonne exactement les mêmes fichiers. */
const SEED = 1337;

// ---------------------------------------------------------------- recettes

// Une couche = une onde. Champs :
//   wave      'square' | 'triangle' | 'sine' | 'saw' | 'noise'
//   dur       durée de la couche (s) ; delay = départ décalé (s)
//   freq      hauteur de départ (Hz) ; to = hauteur d'arrivée (glissement exponentiel)
//   notes     suite de hauteurs jouées l'une après l'autre (arpège), step = durée d'une note
//   duty      rapport cyclique du carré (0.5 = carré plein, 0.125 = plus nasillard)
//   vib       { depth (fraction de la hauteur), rate (Hz) } : vibrato
//   attack    montée du volume (s) ; hold = part de la durée tenue au maximum ; curve = raideur
//             de la chute (1 = linéaire, plus grand = plus sec)
//   vol       volume relatif de la couche
// Pour le bruit, freq = vitesse à laquelle la valeur aléatoire change : grave = grondement,
// aigu = souffle. C'est le bruit « 8-bit » des vieilles consoles.

/** @type {Record<string, Array<Record<string, unknown>>>} */
const SOUNDS = {
  // Trait arcanique : « piou » magique, clair, pas agressif (il tire souvent).
  'bolt-shoot': [
    { wave: 'square', duty: 0.25, freq: 1300, to: 420, dur: 0.09, curve: 2, vol: 0.45 },
    {
      wave: 'sine',
      freq: 1900,
      to: 900,
      dur: 0.13,
      curve: 1.5,
      vol: 0.55,
      vib: { depth: 0.04, rate: 40 },
    },
  ],
  // Explosion du Trait éclaté : souffle qui s'assombrit + coup grave.
  'bolt-burst': [
    { wave: 'noise', freq: 4000, to: 250, dur: 0.34, curve: 2, vol: 0.8 },
    { wave: 'square', duty: 0.5, freq: 200, to: 45, dur: 0.22, curve: 2, vol: 0.5 },
  ],
  // Aura qui brûle : petit crépitement très court (joué en continu, doit se faire oublier).
  'aura-burn': [{ wave: 'noise', freq: 9000, to: 5000, dur: 0.06, curve: 3, vol: 1 }],
  // Orbe runique : « tink » cristallin.
  'orb-hit': [
    { wave: 'triangle', freq: 2100, to: 1600, dur: 0.09, curve: 2, vol: 0.7 },
    { wave: 'sine', freq: 3150, dur: 0.05, curve: 2, vol: 0.3 },
  ],
  // Épée : souffle qui balaie de l'aigu vers le grave (montée de 6 ms pour le « whoosh »).
  'sword-slash': [
    { wave: 'noise', freq: 11000, to: 1800, dur: 0.2, attack: 0.006, curve: 1.6, vol: 0.9 },
    { wave: 'square', duty: 0.125, freq: 700, to: 250, dur: 0.07, curve: 2, vol: 0.2 },
  ],
  // Ennemi touché : très sec (il y en a des centaines par minute).
  'enemy-hit': [
    { wave: 'square', duty: 0.5, freq: 320, to: 130, dur: 0.05, curve: 2.5, vol: 0.6 },
    { wave: 'noise', freq: 6000, dur: 0.025, curve: 2, vol: 0.4 },
  ],
  // Ennemi mort : petit « pop » qui descend.
  'enemy-death': [
    { wave: 'square', duty: 0.25, freq: 650, to: 90, dur: 0.13, curve: 1.8, vol: 0.6 },
    { wave: 'noise', freq: 2500, to: 800, dur: 0.08, curve: 2, vol: 0.4 },
  ],
  // Joueur touché : grave, rugueux, doit trancher avec tout le reste.
  'player-hurt': [
    {
      wave: 'saw',
      freq: 190,
      to: 70,
      dur: 0.26,
      curve: 1.5,
      vol: 0.6,
      vib: { depth: 0.08, rate: 30 },
    },
    { wave: 'noise', freq: 1800, to: 500, dur: 0.14, curve: 2, vol: 0.45 },
  ],
  // Gemme d'XP : deux notes très aiguës et rapides, légères.
  'gem-pickup': [
    { wave: 'sine', notes: [1760, 2637], step: 0.03, dur: 0.07, hold: 0.4, curve: 1.5, vol: 1 },
  ],
  // Pièce d'or : le « ding-ding » classique, deux notes montantes.
  'coin-pickup': [
    {
      wave: 'square',
      duty: 0.5,
      notes: [988, 1319],
      step: 0.05,
      dur: 0.18,
      hold: 0.3,
      curve: 1.5,
      vol: 0.55,
    },
    { wave: 'triangle', notes: [1976, 2637], step: 0.05, dur: 0.15, hold: 0.3, curve: 2, vol: 0.3 },
  ],
  // Potion : arpège doux qui monte.
  heal: [
    {
      wave: 'triangle',
      notes: [523, 659, 784, 1047],
      step: 0.07,
      dur: 0.36,
      hold: 0.6,
      curve: 1.5,
      vol: 0.8,
      vib: { depth: 0.01, rate: 12 },
    },
    {
      wave: 'sine',
      notes: [1047, 1319, 1568, 2093],
      step: 0.07,
      dur: 0.34,
      hold: 0.5,
      curve: 2,
      vol: 0.25,
    },
  ],
  // Caisse cassée : craquement de bois (bruit grave) + choc sourd.
  'crate-break': [
    { wave: 'noise', freq: 1400, to: 350, dur: 0.24, curve: 2.2, vol: 0.8 },
    { wave: 'square', duty: 0.5, freq: 150, to: 60, dur: 0.12, curve: 2, vol: 0.45 },
    { wave: 'noise', freq: 3000, dur: 0.05, delay: 0.06, curve: 2, vol: 0.35 },
  ],
  // Level up : arpège majeur qui monte, dernière note tenue.
  'level-up': [
    {
      wave: 'square',
      duty: 0.25,
      notes: [523, 659, 784, 1047, 1319],
      step: 0.08,
      dur: 0.72,
      hold: 0.65,
      curve: 1.5,
      vol: 0.45,
      vib: { depth: 0.006, rate: 7 },
    },
    {
      wave: 'triangle',
      notes: [262, 330, 392, 523, 659],
      step: 0.08,
      dur: 0.72,
      hold: 0.65,
      curve: 1.5,
      vol: 0.45,
    },
  ],
  // Charge du boss (avertissement) : sirène courte qui monte, menaçante.
  'boss-charge': [
    {
      wave: 'saw',
      freq: 140,
      to: 560,
      dur: 0.56,
      attack: 0.02,
      hold: 0.7,
      curve: 2,
      vol: 0.5,
      vib: { depth: 0.05, rate: 14 },
    },
    {
      wave: 'square',
      duty: 0.5,
      freq: 70,
      to: 280,
      dur: 0.56,
      attack: 0.02,
      hold: 0.7,
      curve: 2,
      vol: 0.4,
    },
  ],
  // Invocation (avertissement) : vibrato grave + souffle qui enfle.
  'boss-summon': [
    {
      wave: 'saw',
      freq: 110,
      to: 95,
      dur: 0.76,
      attack: 0.03,
      hold: 0.6,
      curve: 1.5,
      vol: 0.5,
      vib: { depth: 0.12, rate: 6 },
    },
    { wave: 'noise', freq: 400, to: 3500, dur: 0.76, attack: 0.4, hold: 0.2, curve: 2, vol: 0.45 },
  ],
  // Mort du boss : longue explosion qui s'éteint dans le grave.
  'boss-death': [
    { wave: 'noise', freq: 1600, to: 70, dur: 1.45, curve: 1.6, vol: 0.85 },
    { wave: 'square', duty: 0.5, freq: 220, to: 30, dur: 1.0, curve: 1.6, vol: 0.4 },
    {
      wave: 'saw',
      freq: 110,
      to: 25,
      dur: 1.45,
      curve: 1.3,
      vol: 0.3,
      vib: { depth: 0.1, rate: 9 },
    },
  ],
  // Survol d'un bouton : clic minuscule.
  'ui-hover': [{ wave: 'square', duty: 0.5, freq: 2400, to: 2200, dur: 0.025, curve: 2, vol: 0.5 }],
  // Clic : même famille, plus grave et un peu plus long.
  'ui-click': [
    { wave: 'square', duty: 0.5, freq: 1250, to: 850, dur: 0.06, curve: 2, vol: 0.55 },
    { wave: 'triangle', freq: 625, to: 425, dur: 0.06, curve: 2, vol: 0.45 },
  ],
  // ---- 0.3.1 : sons des armes du bloc C (ajoutés à la fin : les sons d'avant ne changent pas,
  // l'aléatoire du bruit est tiré dans l'ordre de la liste).
  // Éclair en chaîne, départ de la décharge : grésillement électrique (souffle très aigu + bourdon
  // en dents de scie secoué par un vibrato rapide, qui donne le « bzzz » de l'arc électrique).
  'chain-zap': [
    { wave: 'noise', freq: 14000, to: 5000, dur: 0.2, curve: 1.6, vol: 0.55 },
    {
      wave: 'saw',
      freq: 520,
      to: 260,
      dur: 0.2,
      curve: 1.4,
      vol: 0.5,
      vib: { depth: 0.35, rate: 70 },
    },
    {
      wave: 'square',
      duty: 0.125,
      freq: 2600,
      to: 1400,
      dur: 0.08,
      curve: 2,
      vol: 0.3,
      vib: { depth: 0.5, rate: 110 },
    },
  ],
  // Éclair en chaîne, ennemi touché : petite étincelle sèche (un coup par saut : doit rester court).
  'chain-hit': [
    { wave: 'noise', freq: 12000, to: 7000, dur: 0.045, curve: 2.5, vol: 0.6 },
    {
      wave: 'square',
      duty: 0.25,
      freq: 1700,
      to: 900,
      dur: 0.05,
      curve: 2.5,
      vol: 0.4,
      vib: { depth: 0.4, rate: 120 },
    },
  ],
  // Foudre de l'Orage : craquement puis grondement grave.
  thunder: [
    { wave: 'noise', freq: 9000, to: 1500, dur: 0.08, curve: 2, vol: 0.7 },
    { wave: 'noise', freq: 1200, to: 120, dur: 0.45, delay: 0.02, curve: 1.6, vol: 0.7 },
    {
      wave: 'saw',
      freq: 110,
      to: 45,
      dur: 0.4,
      delay: 0.02,
      curve: 1.6,
      vol: 0.3,
      vib: { depth: 0.12, rate: 11 },
    },
  ],
  // Hache lancée : souffle qui tourne (vibrato lent sur le bruit = « wou-wou » de la rotation).
  'axe-throw': [
    {
      wave: 'noise',
      freq: 3200,
      to: 1600,
      dur: 0.24,
      attack: 0.02,
      curve: 1.5,
      vol: 0.8,
      vib: { depth: 0.55, rate: 16 },
    },
  ],
  // Lame de métal qui entre (Hache, pointes des Chausse-trapes) : choc grave + tintement.
  'metal-hit': [
    { wave: 'square', duty: 0.5, freq: 240, to: 120, dur: 0.05, curve: 2.5, vol: 0.5 },
    { wave: 'triangle', freq: 1500, to: 1350, dur: 0.07, curve: 2.5, vol: 0.4 },
    { wave: 'noise', freq: 7000, dur: 0.02, curve: 2, vol: 0.35 },
  ],
  // Arc : corde qui claque (grave qui vibre) + flèche qui siffle.
  'bow-shoot': [
    {
      wave: 'triangle',
      freq: 330,
      to: 250,
      dur: 0.12,
      curve: 2,
      vol: 0.7,
      vib: { depth: 0.04, rate: 28 },
    },
    { wave: 'noise', freq: 7000, to: 2500, dur: 0.07, delay: 0.01, curve: 1.8, vol: 0.35 },
  ],
  // Chausse-trapes posées : pointes qui sortent de terre (coup sourd + raclement).
  'spike-place': [
    { wave: 'square', duty: 0.5, freq: 150, to: 80, dur: 0.07, curve: 2.2, vol: 0.5 },
    { wave: 'noise', freq: 2600, to: 900, dur: 0.11, curve: 1.8, vol: 0.55 },
  ],
  // Mine qui saute : gros « boum » grave + souffle qui retombe (plus lourd que bolt-burst).
  'mine-boom': [
    { wave: 'square', duty: 0.5, freq: 120, to: 32, dur: 0.38, curve: 1.8, vol: 0.7 },
    { wave: 'noise', freq: 3000, to: 160, dur: 0.55, curve: 1.6, vol: 0.9 },
    { wave: 'noise', freq: 9000, to: 2000, dur: 0.06, curve: 2.5, vol: 0.4 },
  ],
  // Boss à l'œil (2026-12-01, « le rayon bien énervé ») : toujours ajoutés EN BAS de la liste,
  // l'aléatoire seedé est partagé et les sons d'avant restent identiques au bit près.
  // Visée du regard (1 s + 0,4 s de verrou) : sifflement qui monte et tremble de plus en plus,
  // souffle qui grossit, puis 2 « clics » secs au moment du verrou.
  'gaze-aim': [
    {
      wave: 'saw',
      freq: 180,
      to: 900,
      dur: 1.4,
      attack: 0.15,
      hold: 0.9,
      curve: 3,
      vol: 0.35,
      vib: { depth: 0.06, rate: 14 },
    },
    { wave: 'sine', freq: 360, to: 1800, dur: 1.4, attack: 0.3, hold: 0.9, curve: 3, vol: 0.3 },
    { wave: 'noise', freq: 1500, to: 9000, dur: 1.4, attack: 1, hold: 0.2, curve: 2, vol: 0.25 },
    { wave: 'square', duty: 0.5, freq: 1600, dur: 0.03, delay: 1.0, curve: 2, vol: 0.5 },
    { wave: 'square', duty: 0.5, freq: 1600, dur: 0.03, delay: 1.12, curve: 2, vol: 0.5 },
  ],
  // Tir du regard (1,2 s) : coup d'envoi violent, puis rayon qui gronde et vibre (scie grave
  // qui tremble vite, carré nasillard, souffle épais, sous-grave), qui s'éteint en grognant.
  'gaze-fire': [
    { wave: 'noise', freq: 9000, to: 1500, dur: 0.18, curve: 2, vol: 0.8 },
    { wave: 'square', duty: 0.5, freq: 260, to: 70, dur: 0.25, curve: 1.6, vol: 0.6 },
    {
      wave: 'saw',
      freq: 120,
      to: 95,
      dur: 1.25,
      attack: 0.02,
      hold: 0.75,
      curve: 2,
      vol: 0.55,
      vib: { depth: 0.18, rate: 26 },
    },
    {
      wave: 'square',
      duty: 0.3,
      freq: 240,
      to: 190,
      dur: 1.25,
      attack: 0.02,
      hold: 0.75,
      curve: 2,
      vol: 0.3,
      vib: { depth: 0.1, rate: 33 },
    },
    { wave: 'noise', freq: 2400, to: 1200, dur: 1.25, hold: 0.7, curve: 1.8, vol: 0.45 },
    { wave: 'sine', freq: 55, dur: 1.25, attack: 0.03, hold: 0.7, curve: 2, vol: 0.5 },
  ],
  // Charge de l'Œil (pose enragée) : rugissement grave et rauque qui monte puis retombe.
  'eye-roar': [
    {
      wave: 'saw',
      freq: 90,
      to: 150,
      dur: 0.65,
      attack: 0.08,
      hold: 0.3,
      curve: 1.6,
      vol: 0.6,
      vib: { depth: 0.14, rate: 19 },
    },
    {
      wave: 'square',
      duty: 0.25,
      freq: 180,
      to: 260,
      dur: 0.55,
      attack: 0.06,
      hold: 0.3,
      curve: 1.8,
      vol: 0.3,
      vib: { depth: 0.1, rate: 23 },
    },
    { wave: 'noise', freq: 1200, to: 700, dur: 0.6, attack: 0.05, hold: 0.3, curve: 1.6, vol: 0.5 },
  ],
  // Bête de feu (2026-12-01) : ajoutés en bas, les autres sons ne changent pas (même aléatoire).
  // Bond, annonce (0,9 s) : grognement court quand elle se ramasse (0,3 s), puis souffle d'air
  // qui monte et redescend pendant le saut.
  'beast-leap': [
    {
      wave: 'saw',
      freq: 75,
      to: 110,
      dur: 0.32,
      attack: 0.04,
      hold: 0.5,
      curve: 2,
      vol: 0.6,
      vib: { depth: 0.12, rate: 21 },
    },
    { wave: 'noise', freq: 900, to: 600, dur: 0.3, attack: 0.03, hold: 0.4, curve: 2, vol: 0.35 },
    {
      wave: 'noise',
      freq: 1200,
      to: 6000,
      dur: 0.6,
      delay: 0.3,
      attack: 0.25,
      hold: 0.2,
      curve: 1.5,
      vol: 0.45,
    },
    {
      wave: 'triangle',
      freq: 220,
      to: 520,
      dur: 0.55,
      delay: 0.3,
      attack: 0.2,
      curve: 2,
      vol: 0.2,
    },
  ],
  // Bond, impact : choc très lourd (sous-grave qui tombe), sol qui gronde, gerbe de flammes.
  'beast-land': [
    { wave: 'sine', freq: 90, to: 32, dur: 0.6, curve: 1.8, vol: 0.9 },
    { wave: 'square', duty: 0.5, freq: 140, to: 40, dur: 0.3, curve: 2, vol: 0.55 },
    { wave: 'noise', freq: 900, to: 180, dur: 0.75, curve: 1.8, vol: 0.8 },
    {
      wave: 'noise',
      freq: 7000,
      to: 2500,
      dur: 0.45,
      delay: 0.04,
      attack: 0.02,
      curve: 2,
      vol: 0.4,
    },
  ],
  // Souffle, annonce (0,8 s) : elle inspire (souffle qui monte), braises qui grésillent, grondement.
  'breath-inhale': [
    { wave: 'noise', freq: 700, to: 5500, dur: 0.8, attack: 0.6, hold: 0.25, curve: 4, vol: 0.55 },
    {
      wave: 'saw',
      freq: 65,
      to: 85,
      dur: 0.8,
      attack: 0.3,
      hold: 0.6,
      curve: 3,
      vol: 0.35,
      vib: { depth: 0.1, rate: 17 },
    },
    { wave: 'noise', freq: 9000, dur: 0.8, attack: 0.5, hold: 0.3, curve: 3, vol: 0.15 },
  ],
  // Souffle (1,5 s) : départ explosif, puis rugissement de flammes épais qui ondule et crépite,
  // qui s'éteint à la fin.
  'breath-fire': [
    { wave: 'noise', freq: 6000, to: 1400, dur: 0.25, curve: 2, vol: 0.7 },
    { wave: 'square', duty: 0.5, freq: 180, to: 60, dur: 0.25, curve: 1.8, vol: 0.45 },
    {
      wave: 'noise',
      freq: 1600,
      to: 1000,
      dur: 1.55,
      attack: 0.05,
      hold: 0.75,
      curve: 2,
      vol: 0.7,
      vib: { depth: 0.25, rate: 9 },
    },
    {
      wave: 'noise',
      freq: 7500,
      to: 5000,
      dur: 1.5,
      attack: 0.05,
      hold: 0.7,
      curve: 2.5,
      vol: 0.25,
      vib: { depth: 0.3, rate: 23 },
    },
    {
      wave: 'saw',
      freq: 70,
      to: 58,
      dur: 1.5,
      attack: 0.05,
      hold: 0.7,
      curve: 2,
      vol: 0.35,
      vib: { depth: 0.15, rate: 13 },
    },
  ],
  // Rage (sous 50 % des PV) : rugissement plus long et plus grave que celui de l'Œil, qui monte,
  // tient et finit dans un souffle de flammes.
  'beast-roar': [
    {
      wave: 'saw',
      freq: 60,
      to: 115,
      dur: 1.1,
      attack: 0.1,
      hold: 0.45,
      curve: 1.6,
      vol: 0.65,
      vib: { depth: 0.16, rate: 16 },
    },
    {
      wave: 'square',
      duty: 0.25,
      freq: 120,
      to: 210,
      dur: 0.95,
      attack: 0.08,
      hold: 0.45,
      curve: 1.8,
      vol: 0.3,
      vib: { depth: 0.12, rate: 21 },
    },
    {
      wave: 'noise',
      freq: 1000,
      to: 550,
      dur: 1.05,
      attack: 0.06,
      hold: 0.45,
      curve: 1.6,
      vol: 0.5,
    },
    { wave: 'noise', freq: 5000, to: 1500, dur: 0.6, delay: 0.7, attack: 0.1, curve: 2, vol: 0.35 },
  ],
  // Donjon du duel (2026-12-02) : ajoutés en bas, les autres sons ne changent pas.
  // Portail qui s'ouvre (1 s) : bourdonnement mystique qui monte, scintillement aigu.
  'portal-open': [
    {
      wave: 'sine',
      freq: 140,
      to: 420,
      dur: 1,
      attack: 0.25,
      hold: 0.5,
      curve: 2,
      vol: 0.55,
      vib: { depth: 0.05, rate: 7 },
    },
    {
      wave: 'triangle',
      freq: 700,
      to: 1400,
      dur: 1,
      attack: 0.4,
      hold: 0.4,
      curve: 2,
      vol: 0.25,
      vib: { depth: 0.08, rate: 11 },
    },
    { wave: 'noise', freq: 9000, to: 12000, dur: 0.9, attack: 0.5, hold: 0.3, curve: 3, vol: 0.15 },
  ],
  // Entrée / sortie de l'arène (0,5 s) : aspiration qui monte puis claque.
  'duel-teleport': [
    { wave: 'noise', freq: 500, to: 8000, dur: 0.45, attack: 0.3, hold: 0.2, curve: 3, vol: 0.6 },
    { wave: 'sine', freq: 180, to: 1300, dur: 0.45, attack: 0.25, hold: 0.3, curve: 3, vol: 0.45 },
    { wave: 'square', duty: 0.5, freq: 220, to: 70, dur: 0.15, delay: 0.42, curve: 2, vol: 0.4 },
  ],
  // Fente du Champion (annonce, 0,4 s) : la lame qui chante (« shing ») sur un grognement.
  'champion-dash': [
    { wave: 'triangle', freq: 2600, to: 2300, dur: 0.35, curve: 2.5, vol: 0.45 },
    { wave: 'sine', freq: 3900, dur: 0.25, curve: 3, vol: 0.2 },
    { wave: 'noise', freq: 9000, to: 4000, dur: 0.12, curve: 2, vol: 0.4 },
    {
      wave: 'saw',
      freq: 85,
      to: 120,
      dur: 0.35,
      attack: 0.05,
      hold: 0.4,
      curve: 2,
      vol: 0.35,
      vib: { depth: 0.12, rate: 20 },
    },
  ],
  // Éventail de lames (annonce) : trois sifflements métalliques en rafale.
  'blade-fan': [
    { wave: 'noise', freq: 10000, to: 3000, dur: 0.12, curve: 2, vol: 0.5 },
    { wave: 'noise', freq: 10000, to: 3000, dur: 0.12, delay: 0.08, curve: 2, vol: 0.45 },
    { wave: 'noise', freq: 10000, to: 3000, dur: 0.12, delay: 0.16, curve: 2, vol: 0.4 },
    { wave: 'triangle', freq: 2000, to: 1500, dur: 0.3, curve: 2.5, vol: 0.3 },
  ],
  // Pluie de lames (annonce) : lames qui montent dans le ciel, arpège métallique.
  'blade-rain': [
    {
      wave: 'triangle',
      notes: [880, 1175, 1568, 2093],
      step: 0.08,
      dur: 0.45,
      hold: 0.6,
      curve: 2,
      vol: 0.45,
    },
    { wave: 'noise', freq: 3000, to: 9000, dur: 0.45, attack: 0.2, hold: 0.3, curve: 2, vol: 0.25 },
  ],
  // Une lame qui tombe : coup d'acier planté dans la pierre.
  'blade-land': [
    { wave: 'square', duty: 0.25, freq: 1800, to: 900, dur: 0.06, curve: 2.5, vol: 0.4 },
    { wave: 'noise', freq: 2400, to: 600, dur: 0.16, curve: 2, vol: 0.6 },
    { wave: 'sine', freq: 120, to: 50, dur: 0.18, curve: 2, vol: 0.55 },
  ],
  // Phase 2 du Champion : choc d'armure puis rugissement grave et métallique.
  'champion-roar': [
    { wave: 'square', duty: 0.5, freq: 900, to: 300, dur: 0.12, curve: 2, vol: 0.4 },
    { wave: 'noise', freq: 4000, to: 1500, dur: 0.15, curve: 2, vol: 0.45 },
    {
      wave: 'saw',
      freq: 70,
      to: 130,
      dur: 1,
      delay: 0.08,
      attack: 0.1,
      hold: 0.45,
      curve: 1.6,
      vol: 0.6,
      vib: { depth: 0.15, rate: 18 },
    },
    {
      wave: 'square',
      duty: 0.25,
      freq: 140,
      to: 240,
      dur: 0.85,
      delay: 0.08,
      attack: 0.08,
      hold: 0.45,
      curve: 1.8,
      vol: 0.3,
      vib: { depth: 0.1, rate: 25 },
    },
    {
      wave: 'noise',
      freq: 1100,
      to: 600,
      dur: 0.9,
      delay: 0.08,
      attack: 0.06,
      hold: 0.4,
      curve: 1.6,
      vol: 0.45,
    },
  ],
  // Duel gagné : courte fanfare qui monte.
  'duel-victory': [
    {
      wave: 'square',
      duty: 0.5,
      notes: [523, 659, 784, 1047],
      step: 0.11,
      dur: 0.75,
      hold: 0.7,
      curve: 1.5,
      vol: 0.45,
    },
    {
      wave: 'triangle',
      notes: [262, 330, 392, 523],
      step: 0.11,
      dur: 0.75,
      hold: 0.7,
      curve: 1.5,
      vol: 0.4,
    },
  ],
  // Objets rares des caisses (2026-12-02). Sablier : le temps « se grippe » (glissé qui
  // descend) puis un tic-tac d'horloge.
  'time-stop': [
    { wave: 'square', duty: 0.25, freq: 1400, to: 120, dur: 0.55, curve: 1.2, vol: 0.35 },
    { wave: 'triangle', freq: 700, to: 60, dur: 0.6, curve: 1, vol: 0.45 },
    { wave: 'noise', freq: 6000, dur: 0.03, delay: 0.62, curve: 2, vol: 0.5 },
    { wave: 'square', duty: 0.5, freq: 1800, dur: 0.025, delay: 0.62, curve: 2, vol: 0.3 },
    { wave: 'noise', freq: 4500, dur: 0.03, delay: 0.9, curve: 2, vol: 0.45 },
    { wave: 'square', duty: 0.5, freq: 1350, dur: 0.025, delay: 0.9, curve: 2, vol: 0.25 },
  ],
  // Bombe : énorme explosion grave qui roule.
  'screen-bomb': [
    { wave: 'noise', freq: 3000, to: 200, dur: 1.1, curve: 1.6, vol: 0.9 },
    { wave: 'square', duty: 0.5, freq: 110, to: 30, dur: 0.9, curve: 1.4, vol: 0.6 },
    { wave: 'triangle', freq: 70, to: 25, dur: 1.2, curve: 1.2, vol: 0.7 },
  ],
  // Aimant : aspiration qui monte, puis petit tintement.
  'magnet-pull': [
    { wave: 'noise', freq: 800, to: 5000, dur: 0.6, attack: 0.3, curve: 1.5, vol: 0.4 },
    { wave: 'triangle', freq: 200, to: 900, dur: 0.6, attack: 0.2, curve: 1.2, vol: 0.45 },
    {
      wave: 'square',
      duty: 0.25,
      notes: [1319, 1760],
      step: 0.07,
      dur: 0.18,
      delay: 0.55,
      curve: 1.5,
      vol: 0.3,
    },
  ],
  // Bourse : cascade de pièces.
  purse: [
    {
      wave: 'square',
      duty: 0.25,
      notes: [1568, 2093, 1760, 2349, 1976, 2637],
      step: 0.05,
      dur: 0.36,
      hold: 0.8,
      curve: 1.5,
      vol: 0.35,
    },
    { wave: 'noise', freq: 9000, dur: 0.3, curve: 2, vol: 0.15 },
  ],
  // Carte de super mutation révélée (retournée ou posée, 2026-12-02) : claquement sec de carte,
  // puis un petit tintement grave et doré.
  'card-reveal': [
    { wave: 'noise', freq: 6000, to: 1500, dur: 0.07, curve: 2.5, vol: 0.55 },
    { wave: 'sine', freq: 160, to: 70, dur: 0.12, curve: 2, vol: 0.45 },
    {
      wave: 'square',
      duty: 0.25,
      notes: [784, 1175],
      step: 0.06,
      dur: 0.22,
      delay: 0.04,
      curve: 1.6,
      vol: 0.25,
    },
  ],
  // Guillotine (super mutation) : la lame siffle en tombant, puis choc sec et métallique
  guillotine: [
    { wave: 'noise', freq: 2500, to: 8000, dur: 0.09, curve: 0.6, vol: 0.4 },
    {
      wave: 'square',
      duty: 0.12,
      freq: 1400,
      to: 500,
      dur: 0.06,
      delay: 0.08,
      curve: 2.5,
      vol: 0.35,
    },
    { wave: 'noise', freq: 3000, to: 600, dur: 0.08, delay: 0.08, curve: 3, vol: 0.55 },
    { wave: 'sine', freq: 140, to: 55, dur: 0.12, delay: 0.08, curve: 2, vol: 0.5 },
  ],
  // Surcharge : gros crépitement électrique qui monte, puis claque
  overload: [
    { wave: 'noise', freq: 1500, to: 7000, dur: 0.35, curve: 0.8, vol: 0.45 },
    { wave: 'square', duty: 0.3, freq: 110, to: 440, dur: 0.35, curve: 0.7, vol: 0.3 },
    { wave: 'saw', freq: 55, to: 220, dur: 0.3, curve: 1, vol: 0.25 },
    { wave: 'noise', freq: 9000, to: 2000, dur: 0.12, delay: 0.32, curve: 2.5, vol: 0.5 },
  ],
  // Lance du néant : souffle grave qui s'aspire, puis part
  'void-lance': [
    { wave: 'noise', freq: 400, to: 2500, dur: 0.22, curve: 0.6, vol: 0.5 },
    { wave: 'sine', freq: 70, to: 160, dur: 0.2, curve: 0.8, vol: 0.5 },
    { wave: 'triangle', freq: 900, to: 220, dur: 0.18, delay: 0.16, curve: 2, vol: 0.3 },
  ],
  // Ceinture runique : souffle qui s'ouvre, avec un carillon de runes qui monte
  'rune-belt': [
    { wave: 'noise', freq: 600, to: 3500, dur: 0.6, curve: 0.7, vol: 0.4 },
    { wave: 'triangle', notes: [392, 523, 659, 784], step: 0.12, dur: 0.6, curve: 1.2, vol: 0.25 },
    { wave: 'sine', freq: 90, to: 60, dur: 0.5, curve: 1.5, vol: 0.35 },
  ],
  // Feu d'artifice : sifflement qui monte, puis crépitement en plusieurs petits éclats
  firework: [
    { wave: 'square', freq: 900, to: 2400, dur: 0.18, curve: 0.8, vol: 0.12, duty: 0.3 },
    { wave: 'noise', freq: 4000, dur: 0.08, delay: 0.16, curve: 2, vol: 0.4 },
    { wave: 'noise', freq: 5000, dur: 0.05, delay: 0.26, curve: 2.5, vol: 0.3 },
    { wave: 'noise', freq: 3500, dur: 0.05, delay: 0.33, curve: 2.5, vol: 0.28 },
    { wave: 'noise', freq: 6000, dur: 0.04, delay: 0.39, curve: 2.5, vol: 0.22 },
    { wave: 'noise', freq: 4500, dur: 0.04, delay: 0.46, curve: 3, vol: 0.18 },
  ],
  // Cœur de soleil : l'onde revient, aspiration grave qui monte puis se referme d'un coup sourd
  'solar-return': [
    { wave: 'noise', freq: 2500, to: 400, dur: 0.38, curve: 0.6, vol: 0.32 },
    { wave: 'sine', freq: 55, to: 110, dur: 0.38, curve: 0.8, vol: 0.4 },
    { wave: 'sine', freq: 120, to: 50, dur: 0.18, delay: 0.36, curve: 2, vol: 0.45 },
  ],
  // Zéro absolu : un gelé éclate, verre qui casse (aigu, cristallin, quelques éclats qui tintent)
  'ice-shatter': [
    { wave: 'noise', freq: 7000, dur: 0.07, curve: 2.5, vol: 0.45 },
    { wave: 'square', freq: 2600, to: 1900, dur: 0.06, curve: 2, vol: 0.12, duty: 0.2 },
    { wave: 'sine', freq: 3300, dur: 0.12, delay: 0.04, curve: 2, vol: 0.18 },
    { wave: 'sine', freq: 4200, dur: 0.1, delay: 0.09, curve: 2.5, vol: 0.14 },
    { wave: 'noise', freq: 5000, dur: 0.04, delay: 0.13, curve: 3, vol: 0.2 },
  ],
  // Jugement : le nuage arrive, long grondement de tonnerre qui roule puis craque
  'storm-cloud': [
    { wave: 'noise', freq: 300, to: 120, dur: 1.4, curve: 0.7, vol: 0.5 },
    { wave: 'sine', freq: 45, to: 35, dur: 1.3, curve: 0.8, vol: 0.45 },
    { wave: 'noise', freq: 1800, to: 500, dur: 0.25, delay: 0.5, curve: 2, vol: 0.35 },
    { wave: 'noise', freq: 900, to: 200, dur: 0.6, delay: 0.75, curve: 1.2, vol: 0.3 },
  ],
  // Ciel de flèches : une nuée de flèches qui sifflent en montant, puis retombent en pluie
  'arrow-rain': [
    { wave: 'noise', freq: 1500, to: 5000, dur: 0.35, curve: 0.8, vol: 0.3 },
    { wave: 'noise', freq: 4200, to: 1800, dur: 0.9, delay: 0.3, curve: 1, vol: 0.32 },
    { wave: 'sine', freq: 1900, to: 1300, dur: 0.12, delay: 0.45, curve: 2, vol: 0.08 },
    { wave: 'sine', freq: 2200, to: 1500, dur: 0.12, delay: 0.62, curve: 2, vol: 0.07 },
    { wave: 'sine', freq: 1700, to: 1200, dur: 0.12, delay: 0.8, curve: 2, vol: 0.06 },
  ],
  // Ogive : détonation énorme, grave et longue, souffle qui retombe, puis un écho plus sourd
  'ogive-boom': [
    { wave: 'square', duty: 0.5, freq: 90, to: 22, dur: 0.7, curve: 1.6, vol: 0.8 },
    { wave: 'noise', freq: 2500, to: 90, dur: 1.3, curve: 1.3, vol: 1 },
    { wave: 'noise', freq: 9000, to: 1500, dur: 0.08, curve: 2.5, vol: 0.5 },
    { wave: 'sine', freq: 48, to: 28, dur: 1.4, curve: 1, vol: 0.6 },
    { wave: 'noise', freq: 600, to: 120, dur: 0.6, delay: 0.55, curve: 1.5, vol: 0.35 },
  ],
  // Forêt vivante : une ronce sort de terre, bois qui craque et feuilles qui froissent
  'bramble-grow': [
    { wave: 'noise', freq: 1200, to: 400, dur: 0.05, curve: 2.5, vol: 0.5 },
    { wave: 'square', duty: 0.3, freq: 180, to: 120, dur: 0.04, delay: 0.03, curve: 2, vol: 0.25 },
    { wave: 'noise', freq: 1600, to: 600, dur: 0.05, delay: 0.08, curve: 2.5, vol: 0.4 },
    { wave: 'noise', freq: 5000, to: 2500, dur: 0.18, delay: 0.06, curve: 1.2, vol: 0.18 },
  ],
  // Percée céleste : un trait de lumière, souffle aigu qui file puis tintement clair qui résonne
  'celestial-pierce': [
    { wave: 'noise', freq: 6000, to: 2000, dur: 0.15, curve: 1.5, vol: 0.3 },
    { wave: 'sine', freq: 1760, dur: 0.5, delay: 0.03, curve: 1.6, vol: 0.22 },
    { wave: 'sine', freq: 2640, dur: 0.4, delay: 0.05, curve: 1.8, vol: 0.14 },
    { wave: 'triangle', freq: 3520, dur: 0.3, delay: 0.07, curve: 2, vol: 0.08 },
  ],
  // Baliste (tir) : corde lourde qui claque, bois qui grince, carreau qui siffle en partant
  'ballista-shot': [
    { wave: 'square', duty: 0.4, freq: 140, to: 60, dur: 0.12, curve: 2, vol: 0.7 },
    { wave: 'noise', freq: 2200, to: 300, dur: 0.08, curve: 2.5, vol: 0.6 },
    { wave: 'triangle', freq: 220, to: 180, dur: 0.1, delay: 0.02, curve: 1.5, vol: 0.25 },
    { wave: 'noise', freq: 4500, to: 1800, dur: 0.3, delay: 0.05, curve: 1.2, vol: 0.2 },
  ],
  // Baliste (explosion) : choc lourd et bois qui éclate, poussière qui retombe
  'ballista-burst': [
    { wave: 'square', duty: 0.5, freq: 110, to: 35, dur: 0.35, curve: 1.8, vol: 0.7 },
    { wave: 'noise', freq: 3000, to: 200, dur: 0.5, curve: 1.5, vol: 0.8 },
    { wave: 'noise', freq: 1400, to: 500, dur: 0.06, delay: 0.04, curve: 2.5, vol: 0.4 },
    { wave: 'noise', freq: 1800, to: 600, dur: 0.05, delay: 0.1, curve: 2.5, vol: 0.3 },
  ],
  // Tempête de fer : une hache ricoche, « ting » métallique aigu et court
  'iron-ricochet': [
    { wave: 'noise', freq: 7000, to: 3000, dur: 0.03, curve: 2.5, vol: 0.4 },
    { wave: 'square', duty: 0.2, freq: 1900, to: 1700, dur: 0.12, curve: 2, vol: 0.18 },
    { wave: 'sine', freq: 2850, dur: 0.2, delay: 0.01, curve: 1.8, vol: 0.15 },
  ],
  // Ouragan d'acier : une tornade part, souffle qui monte et tourbillonne
  'tornado-gust': [
    { wave: 'noise', freq: 400, to: 2200, dur: 0.45, curve: 0.8, vol: 0.7 },
    { wave: 'noise', freq: 1500, to: 600, dur: 0.35, delay: 0.25, curve: 1.2, vol: 0.4 },
    { wave: 'sine', freq: 120, to: 240, dur: 0.5, curve: 1, vol: 0.2 },
  ],
  // Écrasement de l'Œil (2026-12-04), ajoutés en bas : les autres sons ne changent pas.
  // Annonce (0,6 s) : grognement sourd qui monte pendant qu'il se cabre.
  'eye-slam-warn': [
    {
      wave: 'saw',
      freq: 70,
      to: 120,
      dur: 0.55,
      attack: 0.1,
      hold: 0.5,
      curve: 1.6,
      vol: 0.55,
      vib: { depth: 0.16, rate: 17 },
    },
    { wave: 'noise', freq: 500, to: 1400, dur: 0.55, attack: 0.4, hold: 0.3, curve: 3, vol: 0.3 },
  ],
  // Coup : choc très grave, sol qui craque, poussière.
  'eye-slam': [
    { wave: 'sine', freq: 75, to: 28, dur: 0.7, curve: 1.6, vol: 1 },
    { wave: 'square', duty: 0.5, freq: 120, to: 35, dur: 0.3, curve: 2, vol: 0.55 },
    { wave: 'noise', freq: 1100, to: 150, dur: 0.6, curve: 1.8, vol: 0.85 },
    { wave: 'noise', freq: 5000, to: 1500, dur: 0.3, delay: 0.03, curve: 2, vol: 0.35 },
  ],
  // Prince des démons (0.5.2), ajoutés en bas : les autres sons ne changent pas. Chaque annonce
  // dure ce que dure son `windup` (data/abyss.ts) : la fin du son tombe sur le coup.
  // Griffes, annonce (0,5 s) : lames qui raclent l'une contre l'autre en montant.
  'prince-claws': [
    {
      wave: 'square',
      duty: 0.125,
      freq: 500,
      to: 1500,
      dur: 0.5,
      attack: 0.15,
      hold: 0.7,
      curve: 2,
      vol: 0.35,
      vib: { depth: 0.12, rate: 38 },
    },
    { wave: 'noise', freq: 3000, to: 9000, dur: 0.5, attack: 0.3, hold: 0.5, curve: 2, vol: 0.4 },
    { wave: 'saw', freq: 60, to: 95, dur: 0.5, attack: 0.1, hold: 0.6, curve: 1.5, vol: 0.4 },
  ],
  // Griffes, coup : trois déchirures presque ensemble, une par griffe.
  'prince-slash': [
    { wave: 'noise', freq: 12000, to: 1500, dur: 0.18, curve: 1.6, vol: 0.8 },
    { wave: 'noise', freq: 9000, to: 1100, dur: 0.18, delay: 0.045, curve: 1.6, vol: 0.7 },
    { wave: 'noise', freq: 7000, to: 700, dur: 0.24, delay: 0.09, curve: 1.6, vol: 0.7 },
    { wave: 'square', duty: 0.5, freq: 170, to: 45, dur: 0.28, curve: 2, vol: 0.6 },
  ],
  // Orbes d'abîme, annonce (0,5 s) : accord faux qui enfle, comme aspiré.
  'prince-orbs': [
    {
      wave: 'triangle',
      freq: 110,
      to: 330,
      dur: 0.5,
      attack: 0.35,
      hold: 0.6,
      curve: 2,
      vol: 0.6,
      vib: { depth: 0.05, rate: 22 },
    },
    { wave: 'triangle', freq: 156, to: 467, dur: 0.5, attack: 0.35, hold: 0.6, curve: 2, vol: 0.5 },
    { wave: 'noise', freq: 600, to: 3000, dur: 0.5, attack: 0.4, hold: 0.5, curve: 2, vol: 0.2 },
  ],
  // Un anneau part (3 fois, toutes les 0,5 s) : « vom » grave et rond.
  'prince-ring': [
    {
      wave: 'triangle',
      freq: 420,
      to: 90,
      dur: 0.36,
      curve: 1.6,
      vol: 0.8,
      vib: { depth: 0.06, rate: 26 },
    },
    { wave: 'sine', freq: 130, to: 45, dur: 0.34, curve: 1.6, vol: 0.7 },
    { wave: 'noise', freq: 2500, to: 500, dur: 0.14, curve: 2, vol: 0.3 },
  ],
  // Failles, annonce (0,9 s) : la pierre craque de plus en plus vite, le sol gronde dessous.
  'prince-rifts': [
    { wave: 'noise', freq: 120, to: 420, dur: 0.9, attack: 0.5, hold: 0.7, curve: 2, vol: 0.7 },
    ...[0, 0.26, 0.46, 0.6, 0.7, 0.78, 0.84].map((delay, k) => ({
      wave: 'noise',
      freq: 1800 + k * 350,
      to: 500,
      dur: 0.06,
      delay,
      curve: 2.5,
      vol: 0.5 + k * 0.06,
    })),
    { wave: 'sine', freq: 40, to: 70, dur: 0.9, attack: 0.4, hold: 0.7, curve: 2, vol: 0.5 },
  ],
  // Failles, coup : le sol s'ouvre, puis les flammes prennent.
  'prince-burst': [
    { wave: 'sine', freq: 95, to: 28, dur: 0.6, curve: 1.6, vol: 0.9 },
    { wave: 'noise', freq: 2200, to: 180, dur: 0.5, curve: 1.6, vol: 0.9 },
    {
      wave: 'noise',
      freq: 900,
      to: 2600,
      dur: 0.7,
      delay: 0.15,
      attack: 0.15,
      hold: 0.2,
      curve: 1.8,
      vol: 0.4,
    },
  ],
  // Éclipse (0,7 s) : tout est aspiré vers l'aigu, puis coupé net quand il réapparaît.
  'prince-eclipse': [
    { wave: 'sine', freq: 900, to: 90, dur: 0.3, curve: 1.2, vol: 0.5 },
    {
      wave: 'triangle',
      freq: 70,
      to: 640,
      dur: 0.7,
      attack: 0.55,
      hold: 0.95,
      curve: 1,
      vol: 0.6,
      vib: { depth: 0.08, rate: 14 },
    },
    { wave: 'noise', freq: 300, to: 6000, dur: 0.7, attack: 0.6, hold: 0.9, curve: 1, vol: 0.4 },
  ],
  // Rugissement (arrivée, changements de phase) : le plus grave et le plus long du jeu.
  'prince-roar': [
    {
      wave: 'saw',
      freq: 48,
      to: 98,
      dur: 1.5,
      attack: 0.12,
      hold: 0.5,
      curve: 1.6,
      vol: 0.65,
      vib: { depth: 0.18, rate: 14 },
    },
    {
      wave: 'saw',
      freq: 72,
      to: 139,
      dur: 1.4,
      attack: 0.16,
      hold: 0.45,
      curve: 1.7,
      vol: 0.45,
      vib: { depth: 0.15, rate: 17 },
    },
    {
      wave: 'square',
      duty: 0.25,
      freq: 190,
      to: 330,
      dur: 1.2,
      attack: 0.2,
      hold: 0.35,
      curve: 1.8,
      vol: 0.2,
      vib: { depth: 0.12, rate: 23 },
    },
    { wave: 'noise', freq: 700, to: 1700, dur: 1.4, attack: 0.15, hold: 0.4, curve: 1.8, vol: 0.4 },
  ],
  // Le bord de l'île tremble (2,5 s, ABYSS.collapse), puis tombe : gros choc à la toute fin.
  'abyss-collapse': [
    { wave: 'noise', freq: 90, to: 260, dur: 2.5, attack: 1.2, hold: 0.8, curve: 2, vol: 0.6 },
    ...[0.3, 0.8, 1.15, 1.5, 1.75, 2, 2.2, 2.35].map((delay, k) => ({
      wave: 'noise',
      freq: 1500 - k * 90,
      to: 250,
      dur: 0.12,
      delay,
      curve: 2,
      vol: 0.3 + k * 0.03,
    })),
    { wave: 'sine', freq: 80, to: 24, dur: 0.9, delay: 2.5, curve: 1.5, vol: 1 },
    { wave: 'noise', freq: 1300, to: 90, dur: 1, delay: 2.5, curve: 1.6, vol: 0.9 },
  ],
  // Mort : il s'éteint en descendant très bas, puis une cloche claire (c'est fini).
  'prince-death': [
    {
      wave: 'saw',
      freq: 150,
      to: 26,
      dur: 1.5,
      hold: 0.3,
      curve: 1.4,
      vol: 0.6,
      vib: { depth: 0.2, rate: 12 },
    },
    { wave: 'noise', freq: 2500, to: 80, dur: 1.6, curve: 1.4, vol: 0.7 },
    {
      wave: 'sine',
      notes: [523, 784, 1047],
      step: 0.16,
      dur: 1.3,
      delay: 1.2,
      hold: 0.3,
      curve: 1.6,
      vol: 0.45,
    },
    {
      wave: 'triangle',
      notes: [1047, 1568, 2093],
      step: 0.16,
      dur: 1,
      delay: 1.2,
      hold: 0.3,
      curve: 2,
      vol: 0.18,
    },
  ],
  // Marteau sismique (0.6), ajoutés en bas. Frappe : choc sourd, puis la pierre qui roule.
  'hammer-slam': [
    { wave: 'sine', freq: 110, to: 34, dur: 0.32, curve: 1.8, vol: 1 },
    { wave: 'square', duty: 0.5, freq: 240, to: 70, dur: 0.07, curve: 2, vol: 0.5 },
    { wave: 'noise', freq: 1600, to: 220, dur: 0.45, curve: 1.5, vol: 0.75 },
  ],
  // Gouffre qui se referme : deux plaques de pierre qui claquent.
  'chasm-close': [
    { wave: 'noise', freq: 300, to: 1400, dur: 0.12, attack: 0.08, curve: 2, vol: 0.5 },
    { wave: 'sine', freq: 95, to: 30, dur: 0.45, delay: 0.1, curve: 1.6, vol: 1 },
    { wave: 'noise', freq: 2400, to: 180, dur: 0.4, delay: 0.1, curve: 1.8, vol: 0.8 },
  ],
  // Fléau (0.6), ajoutés en bas : boule qui cogne, chaîne qui fouette, Comète, tête de l'Hydre.
  'flail-hit': [
    { wave: 'sine', freq: 210, to: 80, dur: 0.12, curve: 2, vol: 0.9 },
    { wave: 'square', duty: 0.25, freq: 880, to: 620, dur: 0.05, curve: 2.5, vol: 0.35 },
    { wave: 'noise', freq: 2600, to: 700, dur: 0.07, curve: 2, vol: 0.4 },
  ],
  'flail-whip': [
    { wave: 'noise', freq: 700, to: 3800, dur: 0.18, attack: 0.1, curve: 1.8, vol: 0.7 },
    {
      wave: 'square',
      duty: 0.12,
      freq: 1500,
      to: 1100,
      dur: 0.05,
      delay: 0.12,
      curve: 2,
      vol: 0.2,
    },
  ],
  'comet-crash': [
    { wave: 'sine', freq: 130, to: 30, dur: 0.55, curve: 1.6, vol: 1 },
    { wave: 'noise', freq: 4200, to: 160, dur: 0.6, curve: 1.6, vol: 0.85 },
    { wave: 'square', duty: 0.5, freq: 320, to: 60, dur: 0.12, curve: 2, vol: 0.4 },
  ],
  'hydra-grow': [
    { wave: 'triangle', freq: 110, to: 330, dur: 0.28, attack: 0.05, curve: 1.6, vol: 0.8 },
    { wave: 'noise', freq: 500, to: 1600, dur: 0.22, attack: 0.05, curve: 2, vol: 0.35 },
  ],
  // Garde (0.6) : bouclier qui encaisse un gros coup.
  'guard-block': [
    { wave: 'square', duty: 0.25, freq: 1320, to: 990, dur: 0.22, curve: 2, vol: 0.45 },
    { wave: 'triangle', freq: 440, to: 330, dur: 0.3, curve: 1.8, vol: 0.8 },
    { wave: 'noise', freq: 5000, to: 1800, dur: 0.08, curve: 2.2, vol: 0.5 },
  ],
  // Armes rares (0.6). Rayon prismatique : cristal qui s'allume, grésillement clair, colonne.
  'beam-lock': [
    { wave: 'triangle', freq: 660, to: 1320, dur: 0.2, attack: 0.02, curve: 1.8, vol: 0.7 },
    {
      wave: 'square',
      duty: 0.25,
      freq: 1980,
      to: 2640,
      dur: 0.12,
      delay: 0.05,
      curve: 2,
      vol: 0.2,
    },
  ],
  'beam-burn': [
    { wave: 'square', duty: 0.125, freq: 1500, to: 1200, dur: 0.05, curve: 2, vol: 0.5 },
    { wave: 'noise', freq: 6000, to: 4000, dur: 0.04, curve: 2, vol: 0.4 },
  ],
  zenith: [
    { wave: 'triangle', freq: 1760, to: 110, dur: 0.18, curve: 1.2, vol: 0.7 },
    { wave: 'noise', freq: 3200, to: 300, dur: 0.5, curve: 1.8, vol: 0.7 },
    { wave: 'triangle', freq: 130, to: 50, dur: 0.6, curve: 1.6, vol: 1 },
    {
      wave: 'square',
      duty: 0.25,
      freq: 880,
      to: 1320,
      dur: 0.35,
      delay: 0.06,
      curve: 2,
      vol: 0.25,
    },
  ],
  // Faux des âmes : lame large et grave, souffle des âmes, faux géante.
  'scythe-swing': [
    { wave: 'noise', freq: 700, to: 3000, dur: 0.22, attack: 0.05, curve: 1.8, vol: 0.9 },
    { wave: 'triangle', freq: 300, to: 120, dur: 0.24, attack: 0.03, curve: 1.8, vol: 0.5 },
  ],
  'soul-hit': [
    { wave: 'triangle', freq: 620, to: 260, dur: 0.11, curve: 2, vol: 0.8 },
    { wave: 'noise', freq: 1800, to: 700, dur: 0.07, curve: 2, vol: 0.35 },
  ],
  'soul-free': [
    { wave: 'triangle', freq: 330, to: 740, dur: 0.32, attack: 0.06, curve: 1.6, vol: 0.7 },
    {
      wave: 'triangle',
      freq: 415,
      to: 880,
      dur: 0.3,
      delay: 0.05,
      attack: 0.05,
      curve: 1.8,
      vol: 0.4,
    },
  ],
  'soul-burst': [
    { wave: 'noise', freq: 1400, to: 200, dur: 0.24, curve: 2, vol: 0.8 },
    { wave: 'triangle', freq: 240, to: 70, dur: 0.26, curve: 1.8, vol: 0.8 },
  ],
  reaper: [
    { wave: 'noise', freq: 400, to: 3600, dur: 0.4, attack: 0.1, curve: 1.6, vol: 0.9 },
    { wave: 'triangle', freq: 180, to: 45, dur: 0.75, curve: 1.6, vol: 1 },
    {
      wave: 'square',
      duty: 0.25,
      freq: 233,
      to: 110,
      dur: 0.6,
      delay: 0.08,
      curve: 1.8,
      vol: 0.25,
    },
  ],
  // Zéro absolu éveillé (0.6) : choc de glace, puis glissade qui file.
  'ice-bowl': [
    { wave: 'triangle', freq: 1400, to: 500, dur: 0.09, curve: 2, vol: 0.9 },
    { wave: 'noise', freq: 5200, to: 1500, dur: 0.42, attack: 0.03, curve: 1.6, vol: 0.6 },
    { wave: 'sine', freq: 170, to: 80, dur: 0.16, curve: 2, vol: 0.8 },
  ],
  // Ogive éveillée (0.6) : souffle qui monte et se referme, 0,5 s.
  'ogive-pull': [
    { wave: 'noise', freq: 200, to: 3200, dur: 0.5, attack: 0.42, curve: 1.2, vol: 0.8 },
    { wave: 'triangle', freq: 60, to: 420, dur: 0.5, attack: 0.4, curve: 1.2, vol: 0.7 },
  ],
  // Arme rare qui tombe (0.6) : le grand rayon frappe le sol, gronde et vibre pendant qu'il est
  // plein (RELIC_LOOK.pillar : 0,12 s d'ouverture, 1 s plein, 0,5 s pour se resserrer).
  'relic-beam': [
    // Impact : claquement, puis coup très grave
    { wave: 'noise', freq: 11000, to: 900, dur: 0.3, curve: 1.8, vol: 1 },
    { wave: 'square', duty: 0.5, freq: 420, to: 45, dur: 0.4, curve: 1.6, vol: 0.8 },
    { wave: 'sine', freq: 130, to: 38, dur: 0.6, curve: 1.4, vol: 1 },
    // Le rayon : deux dents de scie presque à l'unisson (elles battent) et un carré rugueux
    {
      wave: 'saw',
      freq: 98,
      to: 88,
      dur: 1.6,
      attack: 0.04,
      hold: 0.62,
      curve: 1.8,
      vol: 0.65,
      vib: { depth: 0.16, rate: 28 },
    },
    { wave: 'saw', freq: 149, to: 131, dur: 1.6, attack: 0.04, hold: 0.62, curve: 1.8, vol: 0.45 },
    {
      wave: 'square',
      duty: 0.25,
      freq: 392,
      to: 330,
      dur: 1.5,
      attack: 0.06,
      hold: 0.6,
      curve: 2,
      vol: 0.28,
      vib: { depth: 0.09, rate: 37 },
    },
    { wave: 'noise', freq: 3400, to: 1100, dur: 1.6, hold: 0.6, curve: 1.8, vol: 0.5 },
    { wave: 'sine', freq: 49, dur: 1.6, attack: 0.03, hold: 0.62, curve: 1.8, vol: 0.6 },
  ],
  // Faille (0.6.3), ajoutés en bas. Ouverture : le choc, la roche qui craque de loin en loin, et la
  // lave qui gronde dessous. Fermeture : la pierre qui racle, puis un coup sourd.
  'rift-open': [
    { wave: 'sine', freq: 120, to: 28, dur: 0.6, curve: 1.5, vol: 1 },
    {
      wave: 'saw',
      freq: 85,
      to: 38,
      dur: 0.9,
      attack: 0.03,
      curve: 1.6,
      vol: 0.4,
      vib: { depth: 0.12, rate: 17 },
    },
    { wave: 'noise', freq: 5200, to: 1040, dur: 0.07, delay: 0.05, curve: 2.4, vol: 0.75 },
    { wave: 'noise', freq: 3600, to: 720, dur: 0.07, delay: 0.12, curve: 2.4, vol: 0.75 },
    { wave: 'noise', freq: 4600, to: 920, dur: 0.07, delay: 0.19, curve: 2.4, vol: 0.75 },
    { wave: 'noise', freq: 3000, to: 600, dur: 0.07, delay: 0.28, curve: 2.4, vol: 0.75 },
    { wave: 'noise', freq: 3900, to: 780, dur: 0.07, delay: 0.39, curve: 2.4, vol: 0.75 },
    { wave: 'noise', freq: 2600, to: 520, dur: 0.07, delay: 0.52, curve: 2.4, vol: 0.75 },
    { wave: 'noise', freq: 520, to: 140, dur: 1.1, hold: 0.35, curve: 1.6, vol: 0.7 },
  ],
  'rift-close': [
    { wave: 'noise', freq: 420, to: 1100, dur: 0.22, attack: 0.12, curve: 1.8, vol: 0.55 },
    { wave: 'sine', freq: 88, to: 34, dur: 0.32, delay: 0.16, curve: 1.8, vol: 1 },
    { wave: 'noise', freq: 1500, to: 200, dur: 0.24, delay: 0.16, curve: 2, vol: 0.55 },
  ],
};

// ---------------------------------------------------------------- synthé

/** Aléatoire seedé (mulberry32), comme core/math.ts côté jeu. */
function makeRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Valeur d'une onde (−1 à 1) pour une phase entre 0 et 1. */
function oscillator(wave, phase, duty) {
  switch (wave) {
    case 'square':
      return phase < duty ? 1 : -1;
    case 'triangle':
      return 1 - 4 * Math.abs(phase - 0.5);
    case 'sine':
      return Math.sin(phase * 2 * Math.PI);
    case 'saw':
      return 2 * phase - 1;
    default:
      throw new Error(`onde inconnue : ${wave}`);
  }
}

/** Volume de la couche à l'instant t (0 à 1) : montée, palier, puis chute. */
function envelope(t, layer) {
  const attack = layer.attack ?? 0;
  if (t < attack) return t / attack;
  const holdEnd = attack + (layer.dur - attack) * (layer.hold ?? 0);
  if (t < holdEnd) return 1;
  const rest = layer.dur - holdEnd;
  const x = Math.min(1, (t - holdEnd) / rest);
  return Math.pow(1 - x, layer.curve ?? 1);
}

/** Hauteur de la couche à l'instant t (Hz). */
function frequencyAt(t, layer) {
  let freq;
  if (layer.notes) {
    const index = Math.min(layer.notes.length - 1, Math.floor(t / layer.step));
    freq = layer.notes[index];
  } else if (layer.to !== undefined) {
    freq = layer.freq * Math.pow(layer.to / layer.freq, t / layer.dur);
  } else {
    freq = layer.freq;
  }
  if (layer.vib) freq *= 1 + layer.vib.depth * Math.sin(2 * Math.PI * layer.vib.rate * t);
  return freq;
}

function renderLayer(out, layer, random) {
  const start = Math.round((layer.delay ?? 0) * SAMPLE_RATE);
  const count = Math.round(layer.dur * SAMPLE_RATE);
  const duty = layer.duty ?? 0.5;
  let phase = 0;
  let noiseValue = random() * 2 - 1;
  for (let i = 0; i < count && start + i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    phase += frequencyAt(t, layer) / SAMPLE_RATE;
    let value;
    if (layer.wave === 'noise') {
      // Nouvelle valeur aléatoire à chaque « tour » : la vitesse du tirage donne la hauteur du bruit.
      if (phase >= 1) noiseValue = random() * 2 - 1;
      value = noiseValue;
    } else {
      value = oscillator(layer.wave, phase % 1, duty);
    }
    phase %= 1;
    out[start + i] += value * envelope(t, layer) * (layer.vol ?? 1);
  }
}

function renderSound(layers, random) {
  const duration = Math.max(...layers.map((l) => (l.delay ?? 0) + l.dur));
  const out = new Float64Array(Math.ceil(duration * SAMPLE_RATE));
  for (const layer of layers) renderLayer(out, layer, random);

  // Coupe-bas à ~20 Hz : un carré non symétrique décale le signal (« DC »), ce qui gâche la crête.
  const r = 1 - (2 * Math.PI * 20) / SAMPLE_RATE;
  let prevIn = 0;
  let prevOut = 0;
  for (let i = 0; i < out.length; i++) {
    const y = out[i] - prevIn + r * prevOut;
    prevIn = out[i];
    prevOut = y;
    out[i] = y;
  }

  const fade = Math.round(END_FADE * SAMPLE_RATE);
  for (let i = 0; i < fade && i < out.length; i++) out[out.length - 1 - i] *= i / fade;

  // Tous les fichiers à la même crête : le volume de chaque son se règlera dans le jeu.
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  const gain = Math.pow(10, PEAK_DB / 20) / peak;
  for (let i = 0; i < out.length; i++) out[i] *= gain;
  return out;
}

// ---------------------------------------------------------------- WAV

/** WAV PCM 16 bits mono. */
function encodeWav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    data.writeInt16LE(Math.round(s * 32767), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

// ---------------------------------------------------------------- main

mkdirSync(OUT_DIR, { recursive: true });
const random = makeRandom(SEED);
for (const [name, layers] of Object.entries(SOUNDS)) {
  const samples = renderSound(layers, random);
  writeFileSync(join(OUT_DIR, `${name}.wav`), encodeWav(samples));
  // Premier échantillon audible : doit être tout au début (le son part à l'instant du coup).
  const firstLoud = samples.findIndex((v) => Math.abs(v) > 0.05);
  console.log(
    `${name.padEnd(13)} ${(samples.length / SAMPLE_RATE).toFixed(3)} s  début audible à ${((firstLoud / SAMPLE_RATE) * 1000).toFixed(1)} ms`,
  );
}
console.log(`→ ${Object.keys(SOUNDS).length} sons dans ${OUT_DIR}`);
