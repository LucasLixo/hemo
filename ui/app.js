const { invoke } = window.__TAURI__.core;
const $ = (id) => document.getElementById(id);
const md = window.markdownit({ html: false, linkify: true });
const system = matchMedia('(prefers-color-scheme: dark)');

let data = { favorites: [], rules: [], search: '', theme: '' };
let page = null;
let trail = [];
let request = 0;

const dark = () => (data.theme || (system.matches ? 'dark' : 'light')) === 'dark';
const status = (text) => { $('status').textContent = text; };
let loadError = ''; // if the file is unreadable, nothing is written over it
const persist = async () => {
  if (loadError) { status(loadError); return false; }
  try { await invoke('save', { data }); return true; } catch (e) { status(String(e)); return false; }
};

function show(view) {
  for (const id of ['start', 'page', 'config']) $(id).hidden = id !== view;
  const reading = view === 'page';
  $('star').disabled = $('download').disabled = !reading;
}

function applyTheme() {
  document.documentElement.dataset.theme = dark() ? 'dark' : 'light';
  if (page) render();
}

// With no CSS rule, pages use the bundled Water.css.
async function defaultCss() {
  return (await fetch(`vendor/water-${dark() ? 'dark' : 'light'}.css`)).text();
}

async function render() {
  const sheets = dark() ? page.css_dark : page.css_light;
  const css = sheets.length ? sheets : [await defaultCss()];
  const body = DOMPurify.sanitize(md.render(page.markdown), { RETURN_DOM_FRAGMENT: true });
  for (const link of body.querySelectorAll('a[href]')) {
    const kind = mediaKind(link.getAttribute('href'), location.protocol.startsWith('http'));
    if (!kind) continue;
    const player = document.createElement(kind);
    player.src = link.href;
    if (kind === 'iframe') {
      player.allow = 'fullscreen; encrypted-media';
      player.title = link.textContent;
      player.referrerPolicy = 'strict-origin-when-cross-origin';
    } else {
      player.controls = true;
      player.preload = 'metadata';
    }
    link.before(player);
  }
  const holder = document.createElement('div');
  holder.append(body);
  const styles = css.map((s) => `<style>${s.replace(/<\/style/gi, '<\\/style')}</style>`).join('');
  $('page').srcdoc = `<!doctype html><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="script-src 'none'">
<style>img, video, iframe { max-width: 100%; } video, audio, iframe { display: block; margin: 8px 0; }
iframe { width: 100%; aspect-ratio: 16/9; border: 0; }</style>${styles}<body>${holder.innerHTML}</body>`;
}

// Links stay inside the app: each one goes through Blood.
$('page').addEventListener('load', () => {
  $('page').contentDocument.addEventListener('click', (event) => {
    const link = event.target.closest?.('a[href]');
    if (!link) return;
    event.preventDefault();
    const href = link.getAttribute('href');
    if (/^https?:/i.test(href)) open(href);
  });
});

async function open(input, back = false) {
  const current = ++request;
  status('Carregando…');
  try {
    const result = await invoke('open_page', { input });
    if (current !== request) return; // a newer request took over
    if (page && !back) trail.push(page.url);
    page = result;
    $('address').value = page.url;
    show('page');
    updateStar();
    await render();
    status(page.warnings.join('\n'));
  } catch (error) {
    if (current === request) status(String(error));
  }
}

function updateStar() {
  $('star').textContent = page && data.favorites.some((f) => f.url === page.url) ? '★' : '☆';
}

function home() {
  request++;
  status('');
  $('favorites').replaceChildren(...data.favorites.map((favorite) => {
    const item = document.createElement('li');
    const link = Object.assign(document.createElement('a'), { href: favorite.url, textContent: favorite.title });
    link.addEventListener('click', (e) => { e.preventDefault(); open(favorite.url); });
    const remove = Object.assign(document.createElement('button'), { textContent: '✕', title: 'Remover' });
    remove.addEventListener('click', () => {
      data.favorites = data.favorites.filter((f) => f !== favorite);
      persist();
      updateStar();
      home();
    });
    item.append(link, remove);
    return item;
  }));
  $('empty').hidden = data.favorites.length > 0;
  $('address').value = '';
  show('start');
}

function addRule(rule = {}) {
  const node = $('rule').content.firstElementChild.cloneNode(true);
  for (const field of node.querySelectorAll('[name]')) {
    if (field.type === 'checkbox') field.checked = !!rule[field.name];
    else field.value = rule[field.name] ?? '';
  }
  $('rules').append(node);
}

$('rules').addEventListener('click', (event) => {
  const act = event.target.dataset.act;
  if (!act) return;
  event.preventDefault();
  const box = event.target.closest('fieldset');
  if (act === 'remove') box.remove();
  if (act === 'up') box.previousElementSibling?.before(box);
  if (act === 'down') box.nextElementSibling?.after(box);
});

$('settings').addEventListener('click', () => {
  request++;
  status('');
  $('search').value = data.search;
  $('rules').replaceChildren();
  data.rules.forEach(addRule);
  show('config');
});
$('add-rule').addEventListener('click', () => addRule());
$('save-config').addEventListener('click', async () => {
  data.search = $('search').value.trim();
  data.rules = [...$('rules').children].map((box) => Object.fromEntries(
    [...box.querySelectorAll('[name]')].map((f) => [f.name, f.type === 'checkbox' ? f.checked : f.value.trim()]),
  )).filter((rule) => rule.pattern);
  if (await persist()) status('Configurações salvas.');
});

$('bar').addEventListener('submit', (e) => { e.preventDefault(); open($('address').value); });
$('home').addEventListener('click', home);
$('back').addEventListener('click', () => { const url = trail.pop(); url ? open(url, true) : home(); });
$('theme').addEventListener('click', () => { data.theme = dark() ? 'light' : 'dark'; persist(); applyTheme(); });
system.addEventListener('change', applyTheme);

$('star').addEventListener('click', () => {
  const saved = data.favorites.findIndex((f) => f.url === page.url);
  if (saved >= 0) data.favorites.splice(saved, 1);
  else data.favorites.push({ url: page.url, title: page.markdown.match(/^#{1,3} +(.+)$/m)?.[1] ?? page.url });
  persist();
  updateStar();
});

$('download').addEventListener('change', async () => {
  const format = $('download').value;
  $('download').value = '';
  if (!format) return;
  status('Baixando…');
  try {
    status(`Salvo em ${await invoke('download', { url: page.url, format })}`);
  } catch (error) {
    status(String(error));
  }
});

invoke('load').then((loaded) => { data = loaded; applyTheme(); home(); }, (e) => { loadError = String(e); status(loadError); show('start'); });
