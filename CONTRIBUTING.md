# Contributing

Thanks for helping. These are small widgets, and keeping them small and safe on other people's pages is the whole point, so please read the scope before writing code.

## Setup

You need Node.js 24 or newer.

```sh
npm ci
npm run check        # type check, lint, knip, unused CSS, unit tests, build, size, SRI
npm run serve        # the demo on http://localhost:4173/ and a mock API on http://127.0.0.1:4174/
```

Open `http://localhost:4173/?api=http://127.0.0.1:4174` to point every widget on the demo at the mock API. `CFH_PAGES_PORT` and `CFH_API_PORT` move the two servers to other ports.

Browser tests (Chromium, Firefox and WebKit with a mocked API on another origin, plus axe):

```sh
npx playwright install chromium firefox webkit
npm run test:browser
```

CI runs all of it on every push and pull request.

## Where things are

| Path | What it is |
|---|---|
| `src/coinfenla-widget.ts` | The entry: defines the four elements, each once, in browsers that have what they need. |
| `src/widget.ts` | What every widget shares: attributes, states, refresh, backoff, the US-dollar fallback, the foot. |
| `src/price.ts`, `src/ticker.ts`, `src/list.ts`, `src/converter.ts` | The four elements. |
| `src/parts.ts` | What they are drawn with: a logo, a price, a change, the 7-day line, the line with stops, a sentence. |
| `src/look.ts` | The page's look: every tone worked out from the page's text colour and what stands behind the widget. |
| `src/credit.ts` | The one link: the page's own, shown as the credit. |
| `src/api.ts` | The one request layer: merged calls, the once-a-minute floor, checking every answer. |
| `src/format.ts`, `src/words.ts` | How numbers are written, and what is said. |
| `src/styles.ts` | The one stylesheet. |
| `test/fixtures/` | **The endpoint's contract:** its answers and errors, copied from the API service's contract tests, which write them (the same values; the 200 answers pretty-printed), plus a few bodies only the widgets need (hostile text, unknown values, missing fields, names and prices that are hard to find room for). |
| `docs/` | The demo page. `docs/code.js` writes the code a site pastes; `docs/mock.js` answers like the endpoint, for the demo and the browser tests. |

## The checks

| Command | What it checks |
|---|---|
| `npm run typecheck` | Strict TypeScript, for the widgets and for the tests. |
| `npm run lint` | ESLint with typescript-eslint's strict, type-checked rules. |
| `npm run knip` | No unused files, exports or dependencies. |
| `npm run css:check` | Every `cfh-*` class in `src/styles.ts` is rendered and every rendered class is styled; every tone `src/look.ts` works out is used. |
| `npm test` | Unit tests (Vitest + happy-dom), fed by the fixtures in `test/fixtures/`. |
| `npm run build` | Builds `dist/coinfenla-widget.js` with esbuild. |
| `npm run size` | The size budget: at most 15,360 bytes as Brotli, which every supported browser gets, for all four widgets. |
| `npm run sri -- --check` | The code in `README.md` and `docs/code.js` loads this version from `widgets.coinfenla.com`, and every hash is `dist`'s. |

## `dist/` is committed

A release's `dist/coinfenla-widget.js` is what `widgets.coinfenla.com` serves, and jsDelivr mirrors it straight from the repo's git tags, so the built file lives in git. After any change under `src/`:

1. `npm run build`
2. `npm run sri` and paste the new hash into `README.md`
3. commit `dist/` with the change

CI rebuilds `dist` and fails if it differs from the committed file, so a tag can never carry a stale build. The build gives the same bytes on every machine (LF line endings, a pinned esbuild, minified CSS).

## Rules for the code

- **No runtime dependencies.** Everything ships in one file.
- **One link on a page.** The page's own link is the credit. A widget draws one only where the page has none, `nofollow`, and only one widget on a page does; a widget that shows no credit has no link in it at all. Coins are never links to CoinFenla.
- **It belongs to the page.** The page's font and text colour; every other tone comes from `src/look.ts` and reads at 4.6 to 1 or more on what the widget stands on. A colour never comes from the visitor's device, only from the page.
- **One height for each kind,** whatever the coin, the currency or the state, at every width from 240 px. Nothing a widget shows breaks into two lines; a price is never cut off. The heights are in the README and in `docs/code.js`, and pages keep them free: within version 2 they don't change.
- **A widget looks at its own width** (container queries), never the window's.
- **Plain words.** Only what the prices show, never why, and nothing about what comes next.
- **No tracking.** No cookies, storage, fingerprinting or analytics, and no requests other than the prices and the logos.
- **Text only.** Everything from the server is written with `textContent`, never as HTML; logos only load from `/coin-logos/…` on `https://widgets.coinfenla.com`.
- **One request layer.** Every widget asks through `src/api.ts`, so calls stay merged and the once-a-minute floor holds for pinned copies that can't be patched.
- **Our own names.** Classes inside the shadow root are `cfh-*`; the custom properties a page sets are `--coinfenla-*`, never renamed or removed within version 2.
- **Motion only in the ticker** (and a changed price's colour), resting under the pointer and the keyboard, and none for visitors who ask for less.
- **Every word in English, written by the widgets.** The endpoint sends numbers and codes. The one exception is an error the widgets don't know, which shows the server's message.
- **Fall back safely** on any value or field it doesn't know: the endpoint may add fields and values.
- **Nothing unused:** knip and the CSS check enforce it.
- **Tests for every behaviour,** and a fixture for every new case of the contract: the API service's tests write its answer, and the maintainers copy it here.

## Scope

A few widgets, each the best at one thing. These are out of scope:

- buy and sell ratings, predictions, "fear and greed";
- API keys, accounts, or an uptime promise;
- wrappers for frameworks: the widgets are plain elements;
- anything that adds a second link to a page.

If you're not sure whether something fits, open an issue first.

## Pull requests

Keep them small, with a clear description, passing checks, and the rebuilt `dist` if `src/` changed. Releases (tags `v*`) are made only by the maintainers, from a `dist` that CI built.
