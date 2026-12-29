# CoinFenla widgets

Crypto prices for any website, in your site's own font and colours, with one link on your page. Six widgets: a **price**, a **chart**, a **ticker**, a **list**, the day's **ups and downs**, and a **converter**. One script of about 16 KB, no framework, no account, no key, no cookies. Free, commercial sites included.

[Demo and builder](https://coinfenla.github.io/coinfenla-widget/) · [CoinFenla](https://www.coinfenla.com) · [MIT licence](LICENSE)

![The widgets on four sites. On a dark one a chart with candles, on a white one a ticker, on a colour gradient the day's ups and downs as two coins in 3D, one standing and one fallen, and on a warm one a price, a list and a converter in rupees. On each they have the site's own font and colours.](docs/img/widgets.png)

- **One link, and your visitors stay with you.** A ticker of ten coins puts one link on your page, not twenty. A coin in a list opens right there, on your page.
- **It looks like your site.** The widgets take your font and your colours by themselves, on a white, a dark or a coloured page, and follow your page when it changes its theme.
- **It says what a move means.** "Is that a lot? Not really. It falls this much about once a week."
- **Your page never jumps.** Each kind has one height, whatever the coin, and the code keeps that place free from the first moment.

## Start here

Put the script on your page once, however many widgets it has:

```html
<script async src="https://widgets.coinfenla.com/2.js"></script>
```

Then put a widget where it should appear:

**Price:** one coin, with its change, whether that is a lot for it, and where it stood a week, a month and a year ago.

```html
<coinfenla-price coin="bitcoin" style="display:block;min-height:256px">Data by <a href="https://www.coinfenla.com/price/bitcoin" target="_blank">CoinFenla</a></coinfenla-price>
```

**Price in a row:** the same coin in a single line.

```html
<coinfenla-price coin="bitcoin" size="row"></coinfenla-price>
```

**Price beside a coin in 3D:** the coin itself, turning a little. Press it, or pull it to the side: its change of the day is on the back.

```html
<coinfenla-price coin="bitcoin" size="coin" style="display:block;min-height:200px"></coinfenla-price>
```

**Chart:** the last day, week, month or year, or all of a coin's days. Simple, as a line, or advanced, with candles, an average and a price scale. Your visitors switch as they like.

```html
<coinfenla-chart coin="bitcoin" style="display:block;min-height:430px">Data by <a href="https://www.coinfenla.com/price/bitcoin" target="_blank">CoinFenla</a></coinfenla-chart>
<coinfenla-chart coin="ethereum" mode="advanced" period="1y"></coinfenla-chart>
```

**Ticker:** a strip for the top of a page. The coins stand still to be read, then turn over to the next ones.

```html
<coinfenla-ticker top="10" style="display:block;min-height:54px">Data by <a href="https://www.coinfenla.com/" target="_blank">CoinFenla</a></coinfenla-ticker>
```

**List:** the largest coins, the ones you name, or the day's gainers or losers. A tap opens a coin where it stands.

```html
<coinfenla-list top="5" style="display:block;min-height:300px">Data by <a href="https://www.coinfenla.com/" target="_blank">CoinFenla</a></coinfenla-list>
<coinfenla-list coins="bitcoin,ethereum,solana"></coinfenla-list>
<coinfenla-list show="gainers" top="5"></coinfenla-list>
```

**Ups and downs:** the large coin that rose the most today stands, the one that fell the most has fallen over. Two real coins in 3D, with their logos.

```html
<coinfenla-movers style="display:block;min-height:300px">Data by <a href="https://www.coinfenla.com/" target="_blank">CoinFenla</a></coinfenla-movers>
```

**Converter:** two numbers, a coin and what it is worth. Type in either one.

```html
<coinfenla-converter coin="bitcoin" currency="EUR" style="display:block;min-height:104px">Data by <a href="https://www.coinfenla.com/price/bitcoin" target="_blank">CoinFenla</a></coinfenla-converter>
```

- **Which coin:** the end of its page's address on CoinFenla, such as `bitcoin` in `https://www.coinfenla.com/price/bitcoin`.
- **The link** is yours: it stands in your page's own code, where you see it and can edit it, and the widget shows it as its credit. One a page is enough: leave it out of the others.
- **The `style`** keeps the widget's place free while the page loads. The [builder](https://coinfenla.github.io/coinfenla-widget/#yours) writes the right height for what you choose.
- They are custom elements, so they work wherever you can write HTML, in a site builder's "embed code" or "custom HTML" block too.

## What you can change

Everything is an attribute, and nothing has to be set.

| Attribute | On | What it does |
|---|---|---|
| `coin` | price, chart, converter | The coin. The one attribute they need. |
| `coins` | ticker, list | Up to 20 coins with commas between them, in your order. |
| `show` | ticker, list | `gainers` or `losers`: the day's biggest moves among the 100 largest coins, without dollar coins, copies of another coin, or coins that hardly trade. |
| `top` | ticker, list | How many, 1 to 20. A ticker has 10 and a list 5 unless you say so. |
| `size` | price | `row` for a single line, `coin` for the coin in 3D beside its price. |
| `mode` | chart | `advanced` to open with candles. |
| `period` | chart | What it opens with: `24h` (unless you say so), `7d`, `1m`, `1y` or `all`. |
| `currency` | all but the ups and downs | `USD` (unless you say so), `EUR` `GBP` `JPY` `CNY` `INR` `AUD` `CHF`, or `auto` for each visitor's own. |
| `hide` | price, chart, ticker, list | What to leave out, with commas: `logo`, `symbol` (the short name), `cents`, `change`, `sentence`, `line` (the line with stops), `week` (a list's 7-day line). A chart leaves out its logo, short name and cents. |
| `link` | list | Your own page for a coin, with `{coin}` where its name goes: `link="/coins/{coin}"`. A tap then goes there. |
| `tap` | list | `none`: a tap does nothing. |
| `move` | ticker | `scroll` for a moving tape, `still` for a strip that waits for the visitor. |
| `look` | ticker | `blocks`: each coin on a block that rolls to the next one. |
| `box` | all | `outline` or `filled`. Without it there is no box. |
| `width` | all | The widest it gets, in pixels, 240 at least. Without it, it fills its place. |

Change an attribute while the page is open and the widget follows at once. `api="…"`, the address the prices come from, is for development and tests.

**`currency="auto"`** goes by the time zone the visitor's device is set to: rupees in India, pounds in Britain, dollars where the widgets don't have the visitor's money. Nothing is looked up and nothing is kept.

## Your colours

The widgets work every colour out from your page: the text has your page's colour, and everything else is as quiet as it can be and still be read, 4.6 to 1 at least. When your page changes its theme by a class or an attribute on its `html` or `body`, they follow at once; any other change they see within a minute. To choose for yourself, set any of these in your own CSS, on the element:

```css
coinfenla-price, coinfenla-chart, coinfenla-ticker, coinfenla-list, coinfenla-movers, coinfenla-converter {
  --coinfenla-ink: #2b2118;
  --coinfenla-surface: #fffaf0;
  --coinfenla-radius: 4px;
}
```

| Property | What it colours |
|---|---|
| `--coinfenla-ink` | Names and prices. The other colours follow from it. |
| `--coinfenla-muted` | The quieter words: short names, "24h", notes. |
| `--coinfenla-line` | The lines between rows, the outline, the circle behind a coin's letter. |
| `--coinfenla-rail` | The line with stops. |
| `--coinfenla-surface` | The widget's own background. Setting it gives the widget a box. |
| `--coinfenla-surface-2` | A filled box, a ticker's blocks. |
| `--coinfenla-up`, `--coinfenla-down` | A rise and a fall. |
| `--coinfenla-radius` | The corners of the box, `12px` unless you say so. |
| `--coinfenla-font` | The font, if it shouldn't be your page's. In a site builder's embed box, which is a page of its own without a font, it is the system's. |

These names stay as they are for all of version 2. The contrast of a colour you choose is yours to check; the builder tells you when one is hard to read.

## What they say

- **A change** always has its arrow, its sign and its period, "▼ −2.55% 24h", so that colour is never the only sign.
- **"Is that a lot?"** compares the last 24 hours with the coin's own last year, counting only days that went the same way. It says how often a move like this comes, never why, and nothing about what comes next.
- **The line with stops** shows where the price stood a year, 30 days and 7 days ago. A stop that a young coin hasn't reached is left out.
- **A chart** shows what the coin's own page on CoinFenla shows, says its period in a sentence and, for each candle, when it was and its open, high, low and close. A coin that is younger than the period says since when.
- **A coin that hardly trades** says so: "Little trading: the price may be off." One that stopped shows its last price with the day: "No trades since 1 Oct 2026."
- **Prices** are written as people write them: two decimals from 1 up, four below that, and four digits that say something for the smallest ($0.0000000002124). Rupees are grouped as in India (₹45,49,323.94).
- **Without prices** the widget says so in the same place and height. After a failed refresh it keeps the last prices for up to 10 minutes and says how old they are ("Updated 4 min ago").
- **Without a rate** for the currency it shows US dollars and says so. It never shows a price in the wrong currency.

## Room

A widget looks at its own width, not the window's, and fits any place from 240 px up.

| Widget | Height |
|---|---|
| Price | 256 px; 28 less without the sentence, 100 less without the line, 26 less without the change |
| Price in a row | 46 px, or 72 where its place is 440 px wide or less and the credit goes under it |
| Price beside a coin in 3D | 200 px |
| Chart | 430 px |
| Ticker | 54 px, or 80 where its place is 330 px wide or less |
| List | 54 px a coin, and 30 for the credit |
| Ups and downs | 300 px |
| Converter | 104 px |

A box adds 26 px (`filled`) or 28 px (`outline`) to all of them but a row and a ticker. A page can't tell a widget's width before it is there, so for a row or a ticker that also stands on phones the builder writes `min-height:clamp(54px,(363px - 100vw)*99,80px)`: 80 px on a small phone, 54 everywhere else.

In a flex row or a table cell a widget takes 340 px if it can have them and 240 at least; a ticker takes all there is and gives way to what stands beside it.

## Accessibility

- A coin in a list is a button that opens and closes, for the keyboard and for screen readers too.
- A chart can be read with the arrow keys, candle by candle, in words.
- A coin in 3D turns at a press, a key or a pull, and says nothing that the words beside it don't. For visitors who ask for less motion it stands still.
- The ticker rests under the pointer and while the keyboard is on it, has a pause button, and a button for the next coins. For visitors who ask for less motion nothing moves by itself.
- Text has a contrast of 4.6 to 1 or more, nothing to tap is under 24 px, and a refresh is never announced.
- Checked with axe in Chromium, Firefox and WebKit on every change.

## Prices and requests

- The prices come from `widgets.coinfenla.com` every minute or so, only while the widget is near the screen and the tab is open. All widgets on a page share their requests.
- A chart and the coins in 3D have a small file of their own (5 and 4 KB), which comes from the same place as the script, only when such a widget comes near the screen. If it can't be had, a chart is the price card and the ups and downs are a list.
- After a failure a widget waits 10 seconds, then longer, up to 5 minutes, or as long as the server asks.
- They are plain requests, without cookies and without anything about your visitor.
- That address is only for the widgets. For your own app there is a [free API](https://www.coinfenla.com/developers).

## Browsers

Chrome and Edge 111, Firefox 115, Safari 16.4 (Mac and iPhone), and anything newer. In an older browser, or without JavaScript, your page shows the plain link.

## Content Security Policy

If your site sends one, add this address to the directives you have:

```
script-src https://widgets.coinfenla.com;
connect-src https://widgets.coinfenla.com;
img-src https://widgets.coinfenla.com;
```

No `'unsafe-inline'` is needed: a browser test runs the widgets with no styles allowed at all. The `style="…"` in the pasted code is the exception; without it only the kept place is lost, and you can set the same `min-height` in your own CSS.

## Privacy for your visitors

- A page with a widget makes the visitor's browser ask one address, `widgets.coinfenla.com`: for the script, the prices and the coins' logos.
- No cookies, nothing kept on the visitor's device, no analytics, no fingerprinting.
- Our server sees those requests as any server does (IP address, time, browser and the site that asked), and counts on which sites the widgets stand. The [privacy policy](https://www.coinfenla.com/privacy) says what is kept and for how long. You may need to name the address in your own privacy notice.

## Using the prices

The prices are for showing, not for trading. Any website may show them with the credit in plain sight beside them; the widgets' section of the [CoinFenla Terms](https://www.coinfenla.com/terms#cfh-doc-widget) has the rest. A price is the last trade on the coin's busiest dollar market among the exchanges we read. There is no uptime promise.

## One exact version, or your own copy

`2.js` is always the latest version 2: fixes and additions reach your page without a change in your code. To stay on one exact file, name its version and its hash; the browser then refuses any other file, and you update by hand:

```html
<script async src="https://widgets.coinfenla.com/2.1.0.js" integrity="sha384-CXvjtrLPIaqzWBjNb95h7sOdnl+Vm7dCmINJ3Vdzp2i8TZoXviNS8jMhvWM8VqM3" crossorigin="anonymous"></script>
```

The same file is on jsDelivr, from this repository's release:

```html
<script async src="https://cdn.jsdelivr.net/gh/coinfenla/coinfenla-widget@2.1.0/dist/coinfenla-widget.js" integrity="sha384-CXvjtrLPIaqzWBjNb95h7sOdnl+Vm7dCmINJ3Vdzp2i8TZoXviNS8jMhvWM8VqM3" crossorigin="anonymous"></script>
```

Or copy the files in `dist/` to your own site and load `coinfenla-widget.js` from there. It looks for the two others, the chart's and the coins', beside itself and then at `widgets.coinfenla.com`, and takes only the ones it was built with. The code is yours to change under the MIT licence (`npm run build` makes your own file); the prices still come from `widgets.coinfenla.com`, with the credit beside them.

## From version 1

Version 1 stays where it is, at `cdn.coinfenla.com/widgets/1/`, and keeps working as it does. To move, change the script's address to `https://widgets.coinfenla.com/2.js` (without `type="module"`); the elements keep their names, `coin`, `coins`, `top`, `currency` and `width` mean the same, and the link in your code becomes the credit. `theme` is gone, because a widget now follows your page; `background`, `border`, `layout` and `chart` are gone too: a widget has no box unless you ask for one, a list has its 7-day line by itself, and the price shows its line with stops.

## Releases, problems, development

Releases are listed in the [changelog](CHANGELOG.md). A security problem: [SECURITY.md](SECURITY.md). To work on the widgets: [CONTRIBUTING.md](CONTRIBUTING.md), in short `npm ci`, `npm run check`, and `npm run serve` for the demo on http://localhost:4173/.

The code is [MIT-licensed](LICENSE), © 2026 Rudranx Digital Labs. The licence covers the code only, not the CoinFenla name, its logo or the prices.
