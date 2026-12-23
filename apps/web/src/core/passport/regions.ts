/**
 * India's coffee regions for the Kaapi passport. Names, states, heights, types and
 * varieties are the Coffee Board of India's own figures (its 13 regional coffees);
 * Koraput is added from other sources. Every source is in docs/kaapi-passport.md.
 */
import type { CoffeeRegionId } from '../../contracts';

export interface CoffeeRegion {
  id: CoffeeRegionId;
  /** The Coffee Board's spelling. */
  name: string;
  /** Where that is, in everyday words. */
  place: string;
  /** Height above sea level in metres, such as "1,000 to 1,500". */
  height: string;
  grows: string;
  varieties?: string;
  /** Other names people print on bags for the same region. Matched as whole words. */
  aliases: readonly string[];
}

export const COFFEE_REGIONS: readonly CoffeeRegion[] = [
  {
    id: 'bababudangiris',
    name: 'Bababudangiris',
    place: 'Baba Budangiri hills, Karnataka',
    height: '1,000 to 1,500',
    grows: 'Arabica',
    varieties: 'S.795, Sln.9, Cauvery',
    aliases: [
      'Baba Budangiris',
      'Baba Budangiri',
      'Bababudangiri',
      'Baba Budan Giri',
      'Baba Budan Giris',
      'Bababudan Giri',
      'Baba Budan',
      'Bababudan',
    ],
  },
  {
    id: 'chikmagalur',
    name: 'Chikmagalur',
    place: 'Western Ghats, Karnataka',
    height: '700 to 1,200',
    grows: 'Arabica and robusta',
    varieties: 'S.795, Sln.5B, Sln.9, Cauvery; Peridenia, S.274, CxR',
    aliases: ['Chikkamagaluru', 'Chikkamagalur', 'Chikmagaluru', 'Chickmagalur'],
  },
  {
    id: 'manjarabad',
    name: 'Manjarabad',
    place: 'Around Sakleshpur, Karnataka',
    height: '900 to 1,100',
    grows: 'Arabica and robusta',
    varieties: 'S.795, Sln.6, Sln.9, Cauvery; S.274, CxR',
    aliases: ['Sakleshpur', 'Sakleshpura', 'Sakaleshpur', 'Sakleshapura'],
  },
  {
    id: 'coorg',
    name: 'Coorg',
    place: 'Kodagu, Karnataka',
    height: '750 to 1,100',
    grows: 'Arabica and robusta',
    varieties: 'S.795, Sln.6, Sln.9, Cauvery; S.274, CxR',
    aliases: ['Kodagu', 'Madikeri'],
  },
  {
    id: 'biligiris',
    name: 'Biligiris',
    place: 'BR Hills, Karnataka and Tamil Nadu',
    height: '1,500 to 2,000',
    grows: 'Arabica',
    varieties: 'S.795, Sln.9, Cauvery',
    aliases: [
      'Biligiri',
      'BR Hills',
      'B.R. Hills',
      'Biligiriranga',
      'Biligirirangana',
      'Biligiri Rangana',
    ],
  },
  {
    id: 'wayanad',
    name: 'Wayanad',
    place: 'Northern Kerala',
    height: '600 to 900',
    grows: 'Robusta',
    varieties: 'Peridenia, S.274, CxR',
    aliases: ['Waynad', 'Wayanaad'],
  },
  {
    id: 'travancore',
    name: 'Travancore',
    place: 'Southern Kerala',
    height: '400 to 1,600',
    grows: 'Mostly robusta',
    varieties: 'S.274, CxR',
    aliases: ['Idukki'],
  },
  {
    id: 'nilgiris',
    name: 'Nilgiris',
    place: 'Nilgiri hills, Tamil Nadu',
    height: '900 to 1,400',
    grows: 'Arabica and robusta',
    varieties: 'S.795, Kents, Cauvery; Peridenia, S.274, CxR',
    aliases: ['Nilgiri', 'Neelgiri', 'Coonoor'],
  },
  {
    id: 'anamalais',
    name: 'Anamalais',
    place: 'Around Valparai, Tamil Nadu',
    height: '1,000 to 1,400',
    grows: 'Arabica',
    varieties: 'S.795, Cauvery, Sln.9',
    aliases: ['Anamalai', 'Anaimalai', 'Anaimalais', 'Anamallais', 'Valparai'],
  },
  {
    id: 'pulneys',
    name: 'Pulneys',
    place: 'Palani hills, Tamil Nadu',
    height: '600 to 2,000',
    grows: 'Arabica',
    varieties: 'S.795, Sln.5B, Sln.9, Sln.10, Cauvery',
    aliases: ['Pulney', 'Palani Hills', 'Palanis', 'Kodaikanal'],
  },
  {
    id: 'sheveroys',
    name: 'Sheveroys',
    place: 'Around Yercaud, Tamil Nadu',
    height: '900 to 1,500',
    grows: 'Arabica',
    varieties: 'S.795, Cauvery, Sln.9',
    aliases: ['Sheveroy', 'Shevaroy', 'Shevaroys', 'Shevroy', 'Yercaud'],
  },
  {
    id: 'araku',
    name: 'Araku Valley',
    place: 'Eastern Ghats, Andhra Pradesh',
    height: '900 to 1,100',
    grows: 'Arabica',
    varieties: 'S.795, Sln.4, Sln.5, Cauvery',
    aliases: ['Araku'],
  },
  {
    id: 'koraput',
    name: 'Koraput',
    place: 'Eastern Ghats, Odisha',
    height: 'About 900',
    grows: 'Arabica',
    aliases: [],
  },
  {
    id: 'brahmaputra',
    name: 'Brahmaputra',
    place: 'The northeastern states',
    height: '800 to 1,200',
    grows: 'Arabica',
    varieties: 'S.795, Cauvery',
    aliases: [
      'Assam',
      'Arunachal',
      'Manipur',
      'Meghalaya',
      'Mizoram',
      'Nagaland',
      'Tripura',
      'Northeast India',
    ],
  },
];

const BY_ID = new Map(COFFEE_REGIONS.map((r) => [r.id, r]));

export function regionById(id: CoffeeRegionId): CoffeeRegion {
  const region = BY_ID.get(id);
  if (!region) throw new Error(`Unknown coffee region ${id}`);
  return region;
}
