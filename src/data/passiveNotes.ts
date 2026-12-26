// Bestiaire, onglet Passifs : exceptions et précisions que les cartes ne disent pas. Clé : id du
// passif, ou `enchant:<id>` pour un enchantement.

export function enchantNoteKey(enchantId: string): string {
  return `enchant:${enchantId}`;
}

export const PASSIVE_NOTES: Readonly<Record<string, string>> = {
  vitality: 'La régénération s’arrête pendant la pause et les level up.',
  swiftness: 'À partir du niveau 6, chaque niveau donne deux fois moins.',
  attraction: 'Attire de plus loin les gemmes, l’or, la nourriture et les objets rares.',
  power: 'Compte aussi pour ton ulti.',
  haste:
    'Ne fait rien aux Orbes runiques ni au Fléau. À partir du niveau 6, chaque niveau donne deux fois moins.',
  impact: 'Les élites reculent bien moins que les autres, les boss jamais.',
  size: 'Allonge l’Épée, l’onde du Marteau et les sauts de l’Éclair. L’orbite des orbes et la chaîne du Fléau s’allongent à peine.',
  velocity:
    'Les projectiles vont aussi plus loin, les orbes et le Fléau tournent plus vite. Rien pour l’Épée, le Marteau, l’Aura, les zones et l’Éclair.',
  duplicator:
    'Ajoute un projectile, un orbe, une boule, une hache, une chaîne, une zone ou une onde. Les Mines et les ronces n’en reçoivent que la moitié ; la Hache du bourreau, 1 tous les 2 niveaux ; les mutations du Marteau, une seule onde, au niveau max. Rien pour l’Aura ni pour l’Épée, sauf la Percée céleste : 1 rebond de plus tous les 2 niveaux.',
  penetration:
    'Retirée des résistances de l’ennemi. Au-delà de sa résistance, le surplus ne sert à rien.',
  carapace: 'Marche contre tous les coups reçus. Plus tu en as déjà, moins chaque niveau compte.',
  fervor: 'S’ajoute à la Ferveur de la Boutique. Rien pendant que l’ulti agit.',

  [enchantNoteKey('lifesteal')]: 'Seuls les ennemis tués par l’arme enchantée te soignent.',
  [enchantNoteKey('momentum')]: 'Rien quand tu es à l’arrêt.',
  [enchantNoteKey('harvest')]: 'Mets-le sur l’arme qui tue le plus.',
  [enchantNoteKey('crit')]:
    'Un critique s’affiche en gros nombre rouge. Sur l’Épée, ses chances s’ajoutent aux siennes.',
  [enchantNoteKey('frenzy')]:
    'S’ajoute à la Hâte. Sur les Orbes runiques, un orbe retouche plus vite le même ennemi.',
  [enchantNoteKey('stun')]: 'Ni les élites ni les boss ne sont figés.',
  [enchantNoteKey('giant')]: 'S’ajoute au passif Taille.',
  [enchantNoteKey('snare')]: 'Ni les élites ni les boss ne sont ralentis.',
  [enchantNoteKey('echo')]:
    'Le 2e coup ne repousse pas, et ne déclenche ni critique ni autre écho.',
  [enchantNoteKey('armorBreak')]:
    'Marche aussi sur les élites et les boss, et profite à toutes tes armes.',
  [enchantNoteKey('guard')]:
    'Un cercle doré autour de toi montre qu’il est prêt. Les coups de moins de 10 dégâts passent sans l’user.',
  [enchantNoteKey('catalyst')]:
    'Tous tes kills peuvent aussi remplir la jauge plus vite : jusqu’à 1,5 s gagnée par seconde au lieu de 1.',
};
