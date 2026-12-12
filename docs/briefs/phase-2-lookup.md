# Coffee app build brief: coffee details lookup and weekly roaster refresh (phase 2)

> Owner decisions in docs/decisions.md override this brief.

2026-12-12 · Shivang

**Build this after the MVP (waves 0 to 3) is in daily use.** It replaces the roaster scraper in section 3e of the plan. It is the first part of the app with a server. Two agents can work in parallel: one on the Worker (sections 2 to 6), one on the app side (section 7), meeting only through the API in section 2. Tags: [Certain] = verified or arithmetic. [Likely] = probably true, not verified. [Guessing] = a starting value to test.

## 0. What the owner decided

- **When a user adds a coffee** with a name and roaster, the app asks a server function to find the coffee's page and fill in its details. The user confirms before anything is saved.
- **Once a week**, the server refreshes the listings of every roaster it already knows, so details and "still on sale" stay current.
- **Host: Cloudflare Workers.** Storage on the server: Cloudflare D1. Web search: Brave Search API.
- **No accounts and no sync.** The server stores roasters and their coffees, never a user's bags, ratings or history.

## 1. Weakest parts (read before building)

1. **A wrong match looks right.** Roasters sell similar coffees and change lots each season, so search can return the wrong page [Likely]. Never save silently: the app shows the matched page and every field for confirmation.
2. **Models can make up details** such as rest days [Likely]. Keep only values that appear in the fetched page, each with the exact text it came from.
3. **Anyone can call a public function and run up the bill.** Rate limits per device and per IP are required before release [Likely].
4. **The weekly refresh costs grow with the number of known roasters, not users,** and every roaster site is different. Expect breakage and alert on it.
5. **Terms and politeness.** Whether fetching a given roaster site is allowed depends on its terms; the legal position in India is unknown [Guessing]. Respect robots.txt, fetch slowly, identify the bot, store facts and links only, never copied text or photos.
6. **Free plan limits.** The Workers free plan allows 10 ms of processing per request and 50 outgoing requests per call [Certain from Cloudflare's limits page]. Plan on the $5 paid plan once real users arrive [Likely].

## 2. API contract (shared by both agents)

Put these types in `shared/enrich-api.ts`, imported by the Worker and the app.

```ts
export interface LookupRequest {
  roaster: string;          // as typed by the user
  coffeeName: string;
  url?: string;             // if the user pasted the coffee's page, skip search
  deviceId: string;         // random UUID kept on the device, for rate limits only
}

export type FieldSource = 'page' | 'listing';

export interface SourcedField<T> { value: T; quote: string; source: FieldSource }

export interface CoffeeDetails {
  pageUrl: string;
  roasterId: string;
  roasterName: string;
  name: SourcedField<string>;
  origin?: SourcedField<string>;
  region?: SourcedField<string>;
  estate?: SourcedField<string>;
  process?: SourcedField<string>;        // normalised: 'washed' | 'natural' | 'honey' | 'anaerobic' | other text
  roastLevel?: SourcedField<'light' | 'medium' | 'dark'>;
  varietal?: SourcedField<string>;
  altitude?: SourcedField<string>;
  tastingNotes?: SourcedField<string[]>;
  restDays?: SourcedField<number>;
  weightGrams?: SourcedField<number>;
  inStock?: boolean;
  lastCheckedAt: string;                 // ISO date-time
}

export type LookupResponse =
  | { status: 'found'; best: CoffeeDetails; others: CoffeeDetails[] }  // others: up to 2 alternatives
  | { status: 'not_found'; reason: 'no_page' | 'no_coffee_on_page' }
  | { status: 'rate_limited'; retryAfterSeconds: number }
  | { status: 'error'; message: string };

export interface RoasterUpdatesRequest { roasterIds: string[]; since: string }
export interface RoasterUpdatesResponse { coffees: CoffeeDetails[]; removedPageUrls: string[] }
```

Endpoints: `POST /v1/lookup`, `POST /v1/roasters/updates`. JSON only, CORS limited to the app's own origin.

## 3. Worker: lookup flow

1. **Validate** the request and check rate limits (section 5).
2. **Cache first:** if D1 holds a coffee for this roaster whose name matches closely and was checked within 7 days, return it without any paid call.
3. **Find the roaster's site:** if the roaster is known in D1, use its stored site. Otherwise one Brave search for the roaster name plus "coffee roasters", and take the top result whose domain looks like the roaster's own shop, not a marketplace or review site. Store the new roaster with its domain and platform.
4. **Find the coffee's page:** if `url` was given, use it after checking it is on the roaster's domain. Otherwise, for a known platform, search the roaster's own product listing (section 4); else one Brave search restricted to the roaster's domain.
5. **Fetch the page:** plain fetch first. Use Cloudflare's browser rendering only if the page text lacks the coffee name, since rendered pages cost more [Likely].
6. **Extract** with a Claude model into a fixed schema. Each field must carry the exact quote from the page; drop any field whose quote is not found in the page text by a plain string check. Use the official Anthropic TypeScript SDK and its structured output support; check the current docs before writing the call.
7. **Normalise** process names and roast levels to the fixed vocabulary.
8. **Store** the coffee in D1 and return `found` with up to 2 alternatives from the same roaster.

**Model choice is the owner's.** Put the model id in an environment variable with no default, and list the options in `README.md`: Claude Haiku 5.5 (`claude-haiku-5-5`, about $0.001 a coffee as estimated earlier), Claude Sonnet 5.5 (`claude-sonnet-5-5`, about $0.02), Claude Opus 5.5 (`claude-opus-5-5`, more again) [Likely on each estimate]. Store the API key with `wrangler secret`, never in code.

## 4. Worker: weekly refresh of known roasters

- **Trigger:** a Cloudflare Cron Trigger once a day. Each run refreshes roasters whose last refresh is 7 or more days old, oldest first, as many as fit in the run's limits; the rest wait for the next day. This spreads the work across the week [Likely].
- **Adapters by platform:** standard Shopify stores often expose public product JSON; WooCommerce has a public Store API [Likely on both, from the plan]. Other sites: the listing page plus extraction. Detect the platform once when a roaster is first stored.
- **For each roaster:** list current products, drop gear, merchandise, subscriptions and gift cards, then update known coffees, add new ones and mark missing ones as removed. Re-extract a coffee's details only when its page changed (compare a hash of the page text).
- **Politeness:** read robots.txt and skip disallowed paths; at most one request every 2 seconds per site [Guessing]; a User-Agent that names the app and a contact page.
- **Alert:** if a roaster returns zero coffees twice in a row, mark it broken and log an error. Logging only for now; no alerting service is chosen.
- **History:** keep `firstSeen`, `lastSeen` and `removedAt` per coffee.

## 5. Abuse and cost limits

- Per `deviceId`: 20 lookups a day. Per IP: 60 lookups a day [Guessing on both]. Return `rate_limited` with a retry time.
- A daily spending stop: count paid calls (search, browser, model) in D1 and refuse new lookups once a set limit is reached, returning `error` with a calm message.
- Cache hits cost nothing and do not count toward the device limit.

## 6. D1 schema

```sql
CREATE TABLE roasters (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, domain TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL,            -- 'shopify' | 'woocommerce' | 'other'
  status TEXT NOT NULL DEFAULT 'ok', -- 'ok' | 'broken'
  lastRefreshAt TEXT, createdAt TEXT NOT NULL
);
CREATE TABLE coffees (
  id TEXT PRIMARY KEY, roasterId TEXT NOT NULL REFERENCES roasters(id),
  pageUrl TEXT NOT NULL UNIQUE, details TEXT NOT NULL,   -- JSON CoffeeDetails
  pageHash TEXT, inStock INTEGER, firstSeen TEXT NOT NULL, lastSeen TEXT NOT NULL, removedAt TEXT
);
CREATE TABLE usage (day TEXT, key TEXT, count INTEGER, PRIMARY KEY (day, key));
CREATE TABLE refresh_runs (
  id TEXT PRIMARY KEY, roasterId TEXT, ranAt TEXT, coffeesFound INTEGER, status TEXT, error TEXT
);
```

## 7. App side (`src/features/stock` add sheet, `src/data`, new `src/net`)

- **New layer ****`src/net`****:** the only code that calls the Worker. Use TanStack Query for these calls only (the stack already allows it for server calls). Local data still comes from Dexie.
- **Add a coffee sheet:** turn on the "Fill details from the web" row left by wave 2. After name and roaster are typed, the user taps it; the sheet shows a loading state, then a confirm view listing each field with its value, a "from the page" label and a link to the page. The user can switch to one of the alternatives, edit any field, or skip. Use a typed reducer: `idle → looking_up → confirm | not_found | error`. This flow is the one place where XState may be worth it later; keep the reducer unless it grows past about six states [Guessing].
- **Saving:** the bag stores the confirmed values plus `sourceUrl`, `remoteCoffeeId`, `roasterId` and a per-field source ('page', 'user', 'default'). This needs Dexie schema version 2 with an upgrade function and a test that upgrades a version 1 database. Rest days from the page set the bag's `freshness.restDays`; otherwise the default curve stays.
- **Weekly data on the phone:** with no sync, the app pulls updates. On open, at most once a day, call `/v1/roasters/updates` with the roaster ids of the user's bags and the last pull time. Update only fields whose source is 'page' and that the user has not edited, and show a quiet note when a coffee the user has is no longer on sale.
- **Offline:** if the call fails, keep the manual form fully usable. Never block adding a coffee on the network.
- **Privacy:** requests carry the roaster name, coffee name, an optional link and the random device id. Nothing else.

## 8. Tests

- Worker unit tests with recorded fixture pages (Shopify, WooCommerce, one custom site), never live sites in CI.
- The quote check drops a field whose quote is not on the page.
- Rate limits and the daily spending stop.
- Refresh: new, changed and removed coffees are recorded; two empty runs mark a roaster broken.
- App: the add sheet in every state, with a mocked API; the version 2 upgrade; the daily pull updates only unedited 'page' fields.

## 9. Done when

- `wrangler dev` serves both endpoints against a local D1.
- A lookup for a real coffee from a roaster the owner chooses returns correct fields with quotes, checked by hand.
- The cron run refreshes the fixture roasters and logs a `refresh_runs` row each.
- Costs per lookup and per weekly run are measured on 20 real coffees and written in the pull request.

## 10. Questions for the owner before building

- Which model to use for extraction (section 3).
- The daily spending limit for the stop in section 5.
- Whether to ask favourite roasters for permission or a feed before refreshing their sites weekly.
