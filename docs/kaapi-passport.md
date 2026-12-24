# Kaapi passport

A sketch map of India's coffee regions, a stamp for each one brewed, and what was brewed on
the hardest days. Opened from the Beans tab (`/passport`, `/passport/:regionId`).

## Rules

- **A stamp comes from brewing.** Adding a bag does not earn one; undoing the only brew takes it back. Nothing is stored for stamps: they are worked out from the action log each time (`core/passport/passport.ts`).
- **A hard day** is a day at or above `HEAVY_DAY_WEIGHT` (0.75), the same line as the best-bag rule: busyness 4 or 5, or an important day set to 3.
- **Nothing is required.** Region, estate and crop are optional. When the coffee's name holds a known estate or region, the add sheet fills them in and says so. Bags saved before this feature get the same reading as a suggestion in the passport, saved only on "Yes".
- **Crop year** is the first year of the October to September season: `harvestYear: 2025` is the 2025/26 crop.
- **`region: 'elsewhere'`** means grown outside India, or a blend. It earns no stamp and is not asked about again.

## Sample coffees

Until there is a real stamp, the passport opens on made-up coffees, labelled as samples on the
page, on every stamp and on every row (owner, 24 December 2026: "Publish passport with dummy data
for now"). A button switches between the samples and the person's own passport; the two are never
mixed. The samples live only in `features/passport/samples.ts` and are never written to the
database, so they stay out of the stock, the brew log, the plan and the export. Set `SAMPLES_ON`
to `false` there to take them out.

## Contract change

Three optional fields on `Bag` in `contracts/types.ts`: `region`, `estate`, `harvestYear`, plus
the `COFFEE_REGION_IDS` list. They are not indexed, so the Dexie schema stays at version 1 and
no upgrade function is needed; a bag without them reads as "not said yet".

## The map

- It draws stretches of coastline only, with no country or state border. The 2021 Geospatial Guidelines (clause xiii) make Survey of India maps the standard for political maps that show such borders, so this map shows none. The northeast is a labelled panel with no outline for the same reason.
- The coast comes from Natural Earth's 1:10m land data (public domain), through `tools/make_coast.py`.
- Dots mark one place in each region, not its extent: Mudigere for Chikmagalur, Sakleshpur for Manjarabad, Madikeri for Coorg, Yelandur (at the foot of the BR Hills) for Biligiris, Kalpetta for Wayanad, Idukki for Travancore, Coonoor for Nilgiris, Valparai for Anamalais, Kodaikanal for Pulneys, Yercaud for Sheveroys. Positions are from GeoNames (CC BY 4.0), and from Wikipedia for Baba Budangiri and Araku Valley.
- The map is hidden from screen readers and the Tab key. The stamps and the "Still to brew" list hold a link to every region.

## Sources, collected on 23 December 2026

Most pages were read as stored copies from October to December 2026.

**Regions** (names, states, heights, types, varieties): the Coffee Board of India's 13 regional
coffees, <https://coffeeboard.gov.in/coffee-regions-india.html>. Its page labels Manjarabad and
Brahmaputra with the wrong state in their headings; the text of the page is used here.
Koraput is not on that list. It is added from the Press Information Bureau
(<https://pib.gov.in/PressReleasePage.aspx?PRID=2196210>) and
<https://bluetokaicoffee.com/pages/koraput-coffees>.

**Estates**: each was read on at least one page that names the estate and its region. "One" means
a single source, so check those first if a region looks wrong.

| Estate          | Region         | Sources                                  | Page                                                                                            |
| --------------- | -------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Baarbara        | bababudangiris | Two                                      | <https://www.thewaytocoffee.com/beans/tropical-splash-baarbara-pineapple-fermented/>            |
| Badra           | bababudangiris | Two                                      | <https://www.subko.coffee/pages/coffee>                                                         |
| Bettadakhan     | bababudangiris | Two                                      | <https://www.atlascoffee.com/coffees/bettadakhan-estate/>                                       |
| Bettadamalali   | bababudangiris | One                                      | <https://www.thewaytocoffee.com/beans/bettadamalali-estate-washed/>                             |
| Gundikhan       | bababudangiris | One                                      | <https://bluetokaicoffee.com/pages/gundikhan-estate>                                            |
| Halli Berri     | bababudangiris | One                                      | <https://driftaway.coffee/portfolio/ihb/>                                                       |
| Kalledevarapura | bababudangiris | Two                                      | <https://bluetokaicoffee.com/pages/kalledevarapura-estate>                                      |
| Krishnagiri     | bababudangiris | One                                      | <https://thissideupcoffee.squarespace.com/krishnagiri>                                          |
| Ratnagiri       | bababudangiris | Two                                      | <https://bluetokaicoffee.com/pages/ratnagiri-estate>                                            |
| Thogarihunkal   | bababudangiris | One                                      | <https://bluetokaicoffee.com/pages/thogarihunkal-estate>                                        |
| Badnekhan       | chikmagalur    | Two                                      | <https://www.thewaytocoffee.com/beans/bold-badnekhan-medium-dark-roast/>                        |
| Balanoor        | chikmagalur    | One                                      | <https://eraofwe.com/estate/balanoor/the-estate>                                                |
| Balur           | chikmagalur    | One                                      | <https://nuvkriti.com/shop/bili-hu-balur-estate-arabica-coffee-medium-roast>                    |
| Basankhan       | chikmagalur    | One                                      | <https://bluetokaicoffee.com/pages/basankhan-estate>                                            |
| Gungegiri       | chikmagalur    | One                                      | <https://bluetokaicoffee.com/pages/gungegiri-estate>                                            |
| Hoysala         | chikmagalur    | One                                      | <https://www.thewaytocoffee.com/beans/hoysala-estate-washed-chikmagalur-light-roast>            |
| Karadykan       | chikmagalur    | Two                                      | <https://www.bluetokaicoffee.com/pages/karadykan-estate>                                        |
| Kerehaklu       | chikmagalur    | Two                                      | <https://bluetokaicoffee.com/pages/our-farms>                                                   |
| M.S. Estate     | chikmagalur    | Two                                      | <https://bluetokaicoffee.com/pages/merthi-subbangudigy-estate-m-s-estate>                       |
| Unakki          | chikmagalur    | Two                                      | <https://www.thewaytocoffee.com/beans/unakki-dark-honey>                                        |
| Yelnoorkhan     | chikmagalur    | One                                      | <https://bluetokaicoffee.com/pages/yelnoorkhan-estate>                                          |
| Goorghully      | manjarabad     | Two                                      | <https://bluetokaicoffee.com/pages/goorghully-estate>                                           |
| Harley          | manjarabad     | Two                                      | <https://bluetokaicoffee.com/pages/harley-estate>                                               |
| Sampigehoney    | manjarabad     | One                                      | <https://bluetokaicoffee.com/pages/sampigehoney-estate>                                         |
| Bibi Plantation | coorg          | One                                      | <https://bluetokaicoffee.com/pages/bibi-plantation>                                             |
| Elkhill         | coorg          | Two                                      | <https://www.thewaytocoffee.com/beans/elkhill-estates-anaerobic-washed/>                        |
| Hardoor         | coorg          | Two                                      | <https://www.nationalzoo.si.edu/node/10976>                                                     |
| Mooleh Manay    | coorg          | Four agree, one listing says Chikmagalur | <https://thissideupcoffee.squarespace.com/moolehmanay>                                          |
| Sandalwood      | coorg          | One                                      | <https://bluetokaicoffee.com/pages/sandalwood-estate>                                           |
| Venkids Valley  | coorg          | Two                                      | <https://thissideupcoffee.squarespace.com/venkids>                                              |
| Attikan         | biligiris      | Two                                      | <https://bluetokaicoffee.com/pages/attikan-estate>                                              |
| Balmaadi        | nilgiris       | Two                                      | <https://coffeesource.eu/en/blogs/news/balmaadi-estate>                                         |
| Marvahulla      | nilgiris       | One                                      | <https://bluetokaicoffee.com/pages/marvahulla-estate>                                           |
| Greenland       | anamalais      | One                                      | <https://www.thewaytocoffee.com/beans/greenland-estate-washed-valparai-tamil-nadu-medium-roast> |
| Loyola          | pulneys        | One                                      | <https://bluetokaicoffee.com/pages/loyola-estate>                                               |
| St. Joseph      | pulneys        | Two                                      | <https://bluetokaicoffee.com/collections/coffee-and-coffee-products/products/st-joseph-estate>  |
| Cauvery Peak    | sheveroys      | Two                                      | <https://extractcoffee.co.uk/ethical-coffee-sourcing/cauvery-peak-coffee-estate>                |
| Gowri           | sheveroys      | Two                                      | <https://bluetokaicoffee.com/pages/gowri-estate>                                                |
| Hidden Falls    | sheveroys      | One                                      | <https://bluetokaicoffee.com/pages/hidden-falls-estate>                                         |
| Kudiraipanjan   | sheveroys      | Two                                      | <https://pkccoffee.com/farm.html>                                                               |
| Riverdale       | sheveroys      | Two                                      | <https://bluetokaicoffee.com/pages/riverdale-estate-farm>                                       |
| Stanmore        | sheveroys      | Two                                      | <https://bluetokaicoffee.com/pages/stanmore-estate>                                             |

Left out because sources disagree or no page names the region: Salawara, Mylemoney, Melkodige,
Yelliemadaloo, Seethargundu (Nelliampathy, which the Coffee Board page does not place), Varadymullai.
No estate was confirmed for Wayanad, Travancore or Brahmaputra, so their pages list none.
