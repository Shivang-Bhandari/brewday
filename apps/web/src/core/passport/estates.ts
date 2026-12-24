/**
 * Estates the app recognises by name, so typing "Attikan Estate" can fill in Biligiris.
 * Each one was checked on a page that names the estate and its region; the pages are in
 * docs/kaapi-passport.md. Estates whose sources disagree are left out on purpose: a wrong
 * region is worse than an empty one.
 */
import type { CoffeeRegionId } from '../../contracts';

export interface KnownEstate {
  name: string;
  region: CoffeeRegionId;
  /** Other spellings, matched as whole words. */
  aliases?: readonly string[];
  /** Match only the aliases, because the short name alone is too common. */
  aliasOnly?: true;
}

export const KNOWN_ESTATES: readonly KnownEstate[] = [
  { name: 'Baarbara', region: 'bababudangiris' },
  {
    name: 'Badra',
    region: 'bababudangiris',
    aliases: ['Badra Estate', 'Badra Estates', 'Badra Bettadakhan', 'Badra Jagalikal'],
    aliasOnly: true, // "Badra Balehonnur" is another place
  },
  { name: 'Bettadakhan', region: 'bababudangiris' },
  { name: 'Bettadamalali', region: 'bababudangiris' },
  { name: 'Gundikhan', region: 'bababudangiris' },
  { name: 'Halli Berri', region: 'bababudangiris', aliases: ['Kambihalli'] },
  {
    name: 'Kalledevarapura',
    region: 'bababudangiris',
    aliases: ['Kalledeverapura', 'Kalladevarapura'],
  },
  { name: 'Krishnagiri', region: 'bababudangiris' },
  { name: 'Ratnagiri', region: 'bababudangiris' },
  { name: 'Thogarihunkal', region: 'bababudangiris', aliases: ['Thogurihunkal'] },

  { name: 'Badnekhan', region: 'chikmagalur' },
  { name: 'Balanoor', region: 'chikmagalur' },
  { name: 'Balur', region: 'chikmagalur' },
  { name: 'Basankhan', region: 'chikmagalur' },
  { name: 'Gungegiri', region: 'chikmagalur' },
  { name: 'Hoysala', region: 'chikmagalur' },
  { name: 'Karadykan', region: 'chikmagalur', aliases: ['Karadykhan'] },
  { name: 'Kerehaklu', region: 'chikmagalur' },
  {
    name: 'M.S. Estate',
    region: 'chikmagalur',
    aliases: ['MS Estate', 'Merthi Subbangudigy'],
  },
  { name: 'Unakki', region: 'chikmagalur' },
  { name: 'Yelnoorkhan', region: 'chikmagalur' },

  { name: 'Goorghully', region: 'manjarabad', aliases: ['Gorghully'] },
  { name: 'Harley', region: 'manjarabad' },
  { name: 'Sampigehoney', region: 'manjarabad' },

  { name: 'Bibi Plantation', region: 'coorg' },
  { name: 'Elkhill', region: 'coorg' },
  { name: 'Hardoor', region: 'coorg' },
  { name: 'Mooleh Manay', region: 'coorg', aliases: ['Mooley Manay', 'Mooleh Maney'] },
  { name: 'Sandalwood', region: 'coorg', aliases: ['Sandalwood Estate'], aliasOnly: true },
  { name: 'Venkids Valley', region: 'coorg' },

  { name: 'Attikan', region: 'biligiris', aliases: ['Veer Attikan'] },

  { name: 'Balmaadi', region: 'nilgiris' },
  { name: 'Marvahulla', region: 'nilgiris' },

  { name: 'Greenland', region: 'anamalais', aliases: ['Greenland Estate'], aliasOnly: true },

  { name: 'Loyola', region: 'pulneys' },
  { name: 'St. Joseph', region: 'pulneys', aliases: ['St Josephs', "St Joseph's"] },

  { name: 'Cauvery Peak', region: 'sheveroys' },
  { name: 'Gowri', region: 'sheveroys' },
  { name: 'Hidden Falls', region: 'sheveroys' },
  { name: 'Kudiraipanjan', region: 'sheveroys' },
  { name: 'Riverdale', region: 'sheveroys' },
  { name: 'Stanmore', region: 'sheveroys' },
];

export function estatesIn(region: CoffeeRegionId): KnownEstate[] {
  return KNOWN_ESTATES.filter((e) => e.region === region);
}
