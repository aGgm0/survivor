import { enchantIconId, ravenIconUrl } from '../data/sprites';

/**
 * Icônes des armes, mutations et passifs (pack Raven Fantasy Icons, copiées par
 * tools/ui/copy-raven.mjs sous le nom de leur id). Le dossier est ignoré par git (licence) :
 * si une icône manque, on affiche le texte de secours à la place.
 */
export function iconElement(id: string, fallback: string): HTMLElement {
  const img = document.createElement('img');
  img.className = 'icon';
  img.src = ravenIconUrl(id);
  img.alt = fallback;
  img.draggable = false;
  img.addEventListener('error', () => {
    const text = document.createElement('span');
    text.className = 'icon-fallback';
    text.textContent = fallback;
    img.replaceWith(text);
  });
  return img;
}

/**
 * Pastille d'un enchantement, en haut à droite de la case d'une arme (HUD, pause, historique) :
 * l'icône de l'enchantement (rune violette si l'icône manque).
 */
export function enchantBadge(enchantId: string): HTMLElement {
  const badge = document.createElement('span');
  badge.className = 'enchant-badge';
  badge.append(iconElement(enchantIconId(enchantId), '◆'));
  return badge;
}
