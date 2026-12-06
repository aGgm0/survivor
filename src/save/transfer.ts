// Export / import du profil en texte (écran Profil) : pour changer d'ordinateur ou de navigateur,
// ou garder une copie à soi. Le texte est le profil sauvegardé, en base64 derrière un préfixe :
// une seule ligne sans espace ni accolade, qui ne se casse pas quand on la colle dans un message.

import type { Profile } from '../data/profile';
import { PROFILE_VERSION, parseProfile, serializeProfile } from './profileSave';
import { isNewer, isRecord } from './read';

export const EXPORT_PREFIX = 'SURVIVOR-SAVE:';

export function exportProfile(profile: Readonly<Profile>): string {
  return EXPORT_PREFIX + toBase64(JSON.stringify(serializeProfile(profile)));
}

/** Pourquoi un texte collé est refusé */
export type ImportError = 'empty' | 'invalid' | 'newer';

/**
 * Relit un texte exporté (ou le JSON du profil tel quel) sans lui faire confiance. Refusé s'il
 * ne ressemble pas à un profil : un texte quelconque ne doit pas remplacer le profil par un vide.
 */
export function importProfile(text: string): Profile | ImportError {
  const clean = text.replace(/\s+/g, '');
  if (clean === '') return 'empty';
  let json: string;
  try {
    json = clean.startsWith(EXPORT_PREFIX) ? fromBase64(clean.slice(EXPORT_PREFIX.length)) : clean;
  } catch {
    return 'invalid';
  }
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return 'invalid';
  }
  // Un profil exporté porte toujours son numéro de format.
  if (!isRecord(raw) || typeof raw.version !== 'number') return 'invalid';
  if (isNewer(raw, PROFILE_VERSION)) return 'newer';
  return parseProfile(raw);
}

// btoa / atob ne prennent que des caractères sur un octet : on passe par l'UTF-8.
function toBase64(text: string): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(base64: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}
