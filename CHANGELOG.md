# Changelog

All notable changes to the widgets. Versions follow [semantic versioning](https://semver.org/); each release is a git tag (`v1.0.0`) and a [GitHub release](https://github.com/coinfenla/coinfenla-widget/releases). Security fixes are marked **Security**.

## 2.1.0 (2026-12-29)

- **A chart:** `<coinfenla-chart coin="bitcoin">`. The last day, week, month or year, or all of a coin's days; as a line, or with candles, an average and a price scale (`mode="advanced"`). It says its period in a sentence, and each candle in words, for the pointer, a finger and the arrow keys. The candles are those of the coin's page on CoinFenla.
- **Ups and downs:** `<coinfenla-movers>`. Of the 100 largest coins, the one that rose the most today stands, and the one that fell the most has fallen over: two coins in 3D with their own logos.
- **A price beside its coin in 3D:** `size="coin"`. It turns over at a press, a key or a pull, with the day's change on its back.
- The chart and the coins come in small files of their own, only where they are used, pinned by their hashes. Where such a file is refused the widget is a price card or a list.
- The converter's currency picker has its own arrow: some browsers on Linux drew a light box round it on a dark page.
- A list's 7-day lines stand under each other also where price and change are one under the other.

## 2.0.0 (2026-12-29)

New widgets under the same names. Version 1 stays at its own address, unchanged; this one is `https://widgets.coinfenla.com/2.js`.

- **One link.** The link in your own code is the credit, "Data by CoinFenla", and the only link the widgets put on a page. Coins no longer link to CoinFenla: in a list a coin opens where it stands, or goes to your own page with `link="/coins/{coin}"`. Without a link in your code the widget draws one, `rel="nofollow noopener"`. A page with several widgets has one credit.
- **Your site's look by itself.** The page's own font and text colour; every other tone is worked out from them and from what the widget stands on, 4.6 to 1 at least, on a white, a dark, a coloured page, a picture or a gradient. It looks again when the page changes its theme. No box unless you ask for one. `theme`, `background` and `border` are gone.
- **"Is that a lot?"** on the price card and in an opened coin: the answer, and how often the coin moves this far, from its own last year. And the line with stops: where the price stood a year, 30 days and 7 days ago.
- **The ticker stands still to be read,** then turns over; a pause and a "next" button, on a phone too. `move="scroll"` is the tape, `look="blocks"` turns blocks.
- **Lists of the day's gainers and losers:** `show="gainers"` or `show="losers"`, in a list or a ticker.
- **`currency="auto"`:** each visitor's own currency, by the time zone of their device.
- **`hide`, `size="row"`, `tap`, `link`, `box`:** what is shown, a price in a single line, what a tap does, a box.
- **One height for each kind,** whatever the coin or the state, and the code keeps the place free, so the page doesn't move when the widget comes.
- **One address** for the script, the prices and the logos: `widgets.coinfenla.com`.
- The script is a plain one now, `<script async src="…">`, not a module.

## 1.0.1 (2026-12-03)

- **The credit reads "Data from CoinFenla"** (it was "Powered by CoinFenla"): the same words as the API's credit, and they say what the link is, the source of the prices. The link, its place, its mark and its colours are unchanged. Copies that still read "Powered by CoinFenla" stay allowed by the [widgets' terms](https://www.coinfenla.com/terms#cfh-doc-widget). Served from `/widgets/1.0.1/` and as the latest 1.x from `/widgets/1/`.

## 1.0.0 (2026-11-15)

CoinFenla's first release: four widgets in one script, `dist/coinfenla-widget.js` (first line `/*! coinfenla-widget 1.0.0 | …`), served as the latest 1.x from `https://cdn.coinfenla.com/widgets/1/coinfenla-widget.js` (the quick start's address) and as this version from `/widgets/1.0.0/` (mirrored by jsDelivr from this tag as `gh/coinfenla/coinfenla-widget`), reading the widgets' own endpoint, `https://widgets.coinfenla.com/v1/coins`.

- `<coinfenla-price coin="…" chart="7d">`: a coin's logo, name, symbol, price and 24h change, with an optional 7-day line drawn as SVG, coloured by which way the week went.
- `<coinfenla-list coins="…" | top="…" layout="rows|strip">`: rows of coins, or a headline strip of cells side by side that wraps on narrow screens. Coins CoinFenla doesn't know are left out.
- `<coinfenla-ticker coins="…" | top="…">`: a looping strip, CSS only, at a steady speed whatever its width, that pauses on hover and focus and stands still (scrollable by hand) under reduced motion.
- `<coinfenla-converter coin="…">`: an amount of the coin and its value, both editable, with a picker for the 8 currencies; the maths and formatting happen in the widget. For display, not a quote.
- All take `currency`, `theme`, `width` (the widest it gets; at least 200 px, the ticker 240), `background="transparent"`, `border="none"` and `api`.
- **Each coin opens its page** on CoinFenla in a new tab, in the list (rows and strip) and the ticker, from anywhere on its row (`rel="nofollow noopener"`, the referrer kept). "Powered by CoinFenla", with the brand mark, is the one followed link: to the coin's page from the price card and the converter, to the home page from the list and the ticker. Links only ever point at a page on `https://www.coinfenla.com`, and logos only load from `/coin-logos/…` on `https://cdn.coinfenla.com`.
- The endpoint sends numbers and codes only; the widgets write every price, change, badge and note themselves with the browser's `Intl`, as CoinFenla's pages write them: two decimals from 1 up, none in yen, four decimals from 0.01 up to 1, four significant digits below 0.01, each chosen by the price once rounded, lakh grouping for rupees, a true minus. A badge for little trading or no trades.
- **A price that changes** on a refresh takes the up or down colour for about a second: colour only, never announced, never on the first prices or with reduced motion.
- "Updated 4 min ago" in the footer when the prices shown are more than 3 minutes old, worked out again on every refresh by the server's clock (the answer's `now`), so a visitor's wrong clock doesn't change it.
- States: loading, failed refreshes that keep the last prices for up to 10 minutes, unavailable, unknown coins, and US-dollar prices (labelled) when a currency's rate is unavailable. A coin the endpoint doesn't know and a blocked site get the widget's own words ("There's no page for this coin.", "This site can't show these widgets."); another error it doesn't know shows the server's message, as text.
- Refreshes every 60 seconds (plus one jitter per page) on a page-wide clock, while on screen and in a visible tab. Widgets on one page share calls (up to 20 coins each; every ranked list is cut from one top-20 call), each coin is asked for at most once a minute, with backoff after failures and the server's `retryAfter` honoured.
- **Your colours:** 13 custom properties, `--coinfenla-surface` … `--coinfenla-radius` and `--coinfenla-font`, an interface for all of 1.x (the README lists them).
- Light and dark themes (the mark keeps a ring in the dark theme), container queries from 200 px, em sizing (never below 15 px), accessible names and focus, a coin with the keyboard's focus always shown whole, a strict-CSP-friendly stylesheet. The ticker and the strip fill a flex parent and give way first to what sits beside them.
- About 10 KB gzipped for all four, no dependencies.
