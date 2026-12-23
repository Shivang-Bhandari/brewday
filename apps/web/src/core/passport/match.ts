/** Reads a region and estate out of what is printed on a bag. Offline, whole words only. */
import type { Bag, CoffeeRegionId } from '../../contracts';
import { KNOWN_ESTATES } from './estates';
import { COFFEE_REGIONS } from './regions';

export interface PlaceGuess {
  region: CoffeeRegionId;
  estate?: string;
}

/** Lower case, accents and punctuation gone, single spaces, padded so words match whole. */
export function normalise(text: string): string {
  const words = text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  return ` ${words} `;
}

interface Term<T> {
  words: string;
  value: T;
}

/** Longest first, so "Badra Bettadakhan" is tried before "Bettadakhan". */
function terms<T>(entries: readonly [string, T][]): Term<T>[] {
  return entries
    .map(([text, value]) => ({ words: normalise(text), value }))
    .sort((a, b) => b.words.length - a.words.length || (a.words < b.words ? -1 : 1));
}

const ESTATE_TERMS = terms(
  KNOWN_ESTATES.flatMap((e) =>
    [...(e.aliasOnly ? [] : [e.name]), ...(e.aliases ?? [])].map(
      (text): [string, (typeof KNOWN_ESTATES)[number]] => [text, e],
    ),
  ),
);
const REGION_TERMS = terms(
  COFFEE_REGIONS.flatMap((r) =>
    [r.name, ...r.aliases].map((text): [string, CoffeeRegionId] => [text, r.id]),
  ),
);

/**
 * The place a piece of text names, or undefined when it names none the app knows.
 * A region written out wins over the one the estate is known for, with one exception:
 * the Bababudangiris are in Chikmagalur district, so "Ratnagiri, Chikmagalur" stays there.
 */
export function placeFromText(text: string): PlaceGuess | undefined {
  const haystack = normalise(text);
  const estate = ESTATE_TERMS.find((t) => haystack.includes(t.words))?.value;
  const region = REGION_TERMS.find((t) => haystack.includes(t.words))?.value;
  if (!estate) return region ? { region } : undefined;
  const sameHills = estate.region === 'bababudangiris' && region === 'chikmagalur';
  return {
    region: region && !sameHills ? region : estate.region,
    estate: estate.name,
  };
}

/** The place for a bag that does not say yet, from its estate, name and origin. */
export function placeForBag(bag: Pick<Bag, 'name' | 'origin' | 'estate'>): PlaceGuess | undefined {
  return placeFromText([bag.estate, bag.name, bag.origin].filter(Boolean).join(' | '));
}
