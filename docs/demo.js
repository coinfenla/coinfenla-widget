// The demo page: sample prices for the four sites and the states, live prices in the builder when they answer, and the code.
//
//   ?api=http://127.0.0.1:4174           every widget asks that address (the browser tests' mock)
//   ?api=https://widgets.coinfenla.com   every widget asks for live prices, the states included
//
// Any other host is ignored: a link to this page can't make its widgets show somebody else's names and prices.
import { codeOf, COUNTS } from './code.js';
import { answer } from './mock.js';

const SAMPLE = 'https://sample.invalid';
const LIVE = 'https://widgets.coinfenla.com';
const SLUG = /^(?=.{1,100}$)[a-z0-9]+(?:-[a-z0-9]+)*$/;
const find = (selector) => document.querySelector(selector);

/** The origin ?api= names, if it is the live endpoint or one on this machine; otherwise null. */
function allowed(value) {
  try {
    const url = new URL(value);
    const local = ['localhost', '127.0.0.1'].includes(url.hostname) && ['http:', 'https:'].includes(url.protocol);
    return url.origin === LIVE || local ? url.origin : null;
  } catch {
    return null;
  }
}
const api = allowed(new URLSearchParams(location.search).get('api') ?? '');

// Sample prices: what is asked of SAMPLE is answered here, from the fixtures; anything else goes out as usual.
const realFetch = window.fetch.bind(window);
const fixtures = new Map();
const load = (name) => {
  if (!fixtures.has(name)) fixtures.set(name, realFetch(`fixtures/${name}.json`).then((response) => response.json()));
  return fixtures.get(name);
};
const counts = new Map();
window.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.origin !== SAMPLE) return realFetch(input, init);
  const key = url.pathname + url.search;
  const n = (counts.get(key) ?? 0) + 1;
  counts.set(key, n);
  const result = await answer(url, n, load);
  if (!result) return new Promise(() => undefined);
  return new Response(JSON.stringify(result.body), { status: result.status, headers: { 'content-type': 'application/json' } });
};
// With ?api= the widgets ask that address instead, keeping their scenario (/hang, /down, …).
if (api) for (const widget of document.querySelectorAll('[api]')) widget.setAttribute('api', widget.getAttribute('api').replace(SAMPLE, api));

// The widgets' script comes last, so the sample prices are in place before any widget asks.
const script = document.createElement('script');
script.src = 'dist/coinfenla-widget.js';
document.head.append(script);

// ---------- the builder

const form = find('#cfh-demo-form');
const page = find('#cfh-demo-page');
const live = find('#cfh-demo-live');
const place = find('#cfh-demo-place');
/** Where the preview asks: the live prices, unless they don't answer. */
let builderApi = api;

/** What the form says, as docs/code.js takes it. */
function choice() {
  const size = ['row', 'coin'].includes(form.widget.value) ? form.widget.value : '';
  const widget = size ? 'price' : form.widget.value;
  const own = form.which.value === 'own';
  const shows = [...form.querySelectorAll('[name="part"]')].filter((part) => !part.closest('label').hidden && !part.checked);
  const used = [...form.querySelectorAll('[name="use"]:checked')].map(({ value }) => [value, form[value].value + (value === 'radius' ? 'px' : '')]);
  const slugs = form.coins.value.toLowerCase().split(/[\s,]+/).filter((slug) => SLUG.test(slug));
  const coin = form.coin.value.trim().toLowerCase();
  return {
    widget,
    size,
    mode: form.mode.value,
    period: form.period.value,
    coin: SLUG.test(coin) ? coin : 'bitcoin',
    coins: own ? slugs.slice(0, 20) : [],
    show: own ? '' : form.which.value,
    count: Math.min(20, Math.max(1, Math.round(Number(form.count.value)) || (COUNTS[widget] ?? 1))),
    currency: form.currency.value,
    hide: shows.map(({ value }) => value),
    tap: form.tap.value === 'none' ? 'none' : '',
    link: form.tap.value === 'link' ? form.link.value.trim() : '',
    move: form.move.value,
    look: form.blocks.checked ? 'blocks' : '',
    box: form.box.value,
    own: Object.fromEntries(form.font.value ? [...used, ['font', form.font.value]] : used),
  };
}

/** Shows the fields this widget has. */
function fields() {
  const says = { which: form.which.value === 'own' ? 'own' : 'top', tap: form.tap.value, move: form.move.value === 'scroll' ? 'tape' : 'board' };
  const many = COUNTS[form.widget.value] > 0;
  for (const field of form.querySelectorAll('[data-for]')) {
    const { for: kinds, which, tap, move } = field.dataset;
    field.hidden = !kinds.split(' ').includes(form.widget.value) || (many && which && which !== says.which) || (tap && tap !== says.tap) || (move && move !== says.move) || false;
  }
}

function update() {
  fields();
  const chosen = choice();
  const code = codeOf(chosen);
  find('#cfh-demo-snippet').textContent = code;
  // The preview is the code itself, but for the script, which this page has already.
  live.innerHTML = code.slice(code.indexOf('\n') + 1);
  if (builderApi) live.firstElementChild.setAttribute('api', builderApi);
  find('#cfh-demo-hard').textContent = hard(chosen.own);
}

/** Says when the chosen colours are hard to read on the page they are shown on. */
function hard(own) {
  if (!own.ink && !own.up && !own.down) return '';
  const ground = own.surface ?? { paper: '#ffffff', night: '#0b0e13', clay: '#fbf2e4', dusk: '#83315f' }[find('#cfh-demo-ground').value];
  const light = (hex) => {
    const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((part) => (part <= 0.0393 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const pale = ['ink', 'up', 'down'].filter((name) => {
    if (!own[name]) return false;
    const [low, high] = [light(own[name]), light(ground)].sort((a, b) => a - b);
    return (high + 0.05) / (low + 0.05) < 4.5;
  });
  const names = { ink: 'the text', up: 'a rise', down: 'a fall' };
  return pale.length ? `Hard to read on this page: ${pale.map((name) => names[name]).join(', ')}.` : '';
}

/** The preview's place: how wide, and on which page. */
function stand() {
  live.style.maxWidth = `${place.value}px`;
  find('#cfh-demo-wide').textContent = `${place.value} px`;
  page.className = `cfh-demo-site cfh-demo-${find('#cfh-demo-ground').value}`;
  find('#cfh-demo-hard').textContent = hard(choice().own);
}

form.addEventListener('input', (event) => {
  if (event.target === form.widget) form.count.value = String(COUNTS[form.widget.value] ?? 10);
  // Touching a colour chooses it.
  const use = form.querySelector(`[name="use"][value="${event.target.name}"]`);
  if (use) use.checked = true;
  update();
});
form.addEventListener('reset', () => {
  setTimeout(update);
});
form.addEventListener('submit', (event) => {
  event.preventDefault();
});
place.addEventListener('input', stand);
find('#cfh-demo-ground').addEventListener('input', () => {
  stand();
  // Another page: a widget made on it, as on a site of that kind.
  update();
});

find('#cfh-demo-copy').addEventListener('click', () => {
  const say = (words) => () => {
    find('#cfh-demo-copied').textContent = words;
  };
  navigator.clipboard.writeText(find('#cfh-demo-snippet').textContent).then(say('Copied.'), say('Copying failed: select the code and copy it.'));
});

/** Whether the live prices and charts answer, with all that this version shows. */
async function answers() {
  try {
    const response = await realFetch(`${LIVE}/v1/coins?ids=bitcoin&detail=1`, { credentials: 'omit' });
    const { coins } = await response.json();
    const chart = await realFetch(`${LIVE}/v1/chart?coin=bitcoin&period=24h&currency=USD`, { credentials: 'omit' });
    return typeof coins[0].change30d === 'number' && chart.ok;
  } catch {
    return false;
  }
}

if (!api && !(await answers())) builderApi = SAMPLE;
find('#cfh-demo-source').textContent = api
  ? `Every widget on this page asks ${api}.`
  : builderApi
    ? 'The live prices are out of reach from here, so every widget shows sample prices of 28 December 2026.'
    : 'The builder shows live prices; the other widgets show sample prices of 28 December 2026.';
stand();
update();
