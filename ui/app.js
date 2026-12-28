const { invoke } = window.__TAURI__.core;
// The settings screen is a document inside a frame, written once from its template.
const configDoc = document.getElementById('config').contentDocument;
configDoc.open();
configDoc.write('<!doctype html><meta charset="utf-8"><style id="theme-css"></style><body></body>');
configDoc.close();
for (const node of [document.getElementById('settings-view').content, document.querySelector('body > svg')]) {
  configDoc.body.append(configDoc.importNode(node, true));
}
const $ = (id) => document.getElementById(id) ?? configDoc.getElementById(id);
const md = window.markdownit({ html: false, linkify: true });
const system = matchMedia('(prefers-color-scheme: dark)');

let data = {
  favorites: [],
  rules: [],
  search: '',
  theme: '',
  language: '',
  disable_history: false,
  disable_cache: false,
  cache_mb: 0,
  style_light: '',
  style_dark: '',
};
let visits = []; // newest first
// Each tab keeps its own iframe, so switching keeps the scroll position and playing media.
let tabs = [];
let tab; // the active one
let panel = ''; // '' (the tab itself), 'config' or 'history'

const dark = () => (data.theme || (system.matches ? 'dark' : 'light')) === 'dark';
let lang = 'en';
const t = (key) => translate(lang, key);
const useIcon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
// A button that shows only an icon; its title is also its accessible name.
function iconButton(name, title, className = '') {
  const button = Object.assign(document.createElement('button'), { innerHTML: useIcon(name), title, className });
  button.setAttribute('aria-label', title);
  return button;
}
const status = (text) => {
  $('status').textContent = text;
};
const fail = (error) => status(translate(lang, String(error)));

function applyLanguage() {
  lang = resolveLanguage(data.language, navigator.languages);
  for (const doc of [document, configDoc]) {
    doc.documentElement.lang = lang;
    for (const node of doc.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n);
    for (const node of doc.querySelectorAll('[data-i18n-title]')) {
      node.title = t(node.dataset.i18nTitle);
      node.setAttribute('aria-label', node.title);
    }
    for (const node of doc.querySelectorAll('[data-i18n-placeholder]'))
      node.placeholder = t(node.dataset.i18nPlaceholder);
  }
  $('config').title = t('settings');
  for (const each of tabs) each.frame.title = t('page');
  renderTabs();
}

let loadError = ''; // if the file is unreadable, nothing is written over it
const persist = async () => {
  if (loadError) {
    fail(loadError);
    return false;
  }
  try {
    await invoke('save', { data });
    return true;
  } catch (e) {
    fail(e);
    return false;
  }
};

// The main heading names the page; section headings often come before it in menus.
const titleOf = (page) =>
  (page.markdown.match(/^# +(.+)$/m) ?? page.markdown.match(/^#{2,3} +(.+)$/m))?.[1].replace(
    /\[([^\]]*)\]\([^)]*\)/g,
    '$1',
  ) || new URL(page.url).hostname;

// A tab is named after what it shows: a screen of the app, or its page.
function tabTitle(each) {
  if (each === tab && panel) return t(panel === 'config' ? 'settings' : 'history');
  return each.page ? titleOf(each.page) : t('favorites');
}

function renderTabs() {
  if (!tab) return;
  const items = tabs.map((each) => {
    const item = document.createElement('div');
    item.className = each === tab ? 'tab active' : 'tab';
    const name = Object.assign(document.createElement('button'), {
      textContent: tabTitle(each),
      title: each === tab && panel ? '' : (each.page?.url ?? ''),
    });
    name.addEventListener('click', () => select(each));
    const close = iconButton('close', t('close_tab'));
    close.addEventListener('click', () => closeTab(each));
    item.append(name, close);
    return item;
  });
  const add = iconButton('add', t('new_tab'), 'new');
  add.addEventListener('click', () => newTab());
  $('tabs').replaceChildren(...items, add);
  $('tabs').querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

// Brings the toolbar and the visible view in line with the active tab.
function refresh() {
  const view = panel || (tab.page ? 'page' : 'start');
  $('history').hidden = view !== 'history';
  $('start').hidden = view !== 'start';
  $('config').hidden = view !== 'config';
  // Inactive frames are only invisible: removing their layout would lose the scroll position.
  for (const each of tabs) each.frame.classList.toggle('inactive', !(view === 'page' && each === tab));
  $('star').disabled = $('download').disabled = $('find').disabled = view !== 'page';
  // Back is only useless on the start screen of a tab that never opened a page.
  $('back').disabled = view === 'start' && !tab.back.length;
  $('forward').disabled = !tab.forward.length;
  $('address').value = view === 'page' ? tab.page.url : '';
  if (view === 'start') renderFavorites();
  if (view === 'history') renderHistory();
  updateStar();
  closeMenu();
  syncBackListener();
  showLink('');
  renderTabs();
  syncChrome();
  status(tab.status);
}

function select(next) {
  closeFind();
  panel = '';
  tab = next;
  refresh();
}

function newTab(input, background = false) {
  const frame = document.createElement('iframe');
  frame.title = t('page');
  const created = { frame, page: null, back: [], forward: [], status: '', request: 0 };
  frame.addEventListener('load', () => wireFrame(created));
  $('frames').append(frame);
  tabs.push(created);
  if (background && tab) refresh();
  else select(created);
  if (input) open(input, undefined, created);
}

function closeTab(closed) {
  const index = tabs.indexOf(closed);
  closed.request++; // drops a load still in flight
  if (closed === tab) closeFind();
  closed.frame.remove();
  tabs.splice(index, 1);
  if (!tabs.length) newTab();
  else if (closed === tab) select(tabs[Math.min(index, tabs.length - 1)]);
  else refresh();
}

function applyTheme() {
  document.documentElement.dataset.theme = dark() ? 'dark' : 'light';
  for (const each of tabs) if (each.page) render(each);
  styleSettings();
}

// The toolbar and the app's own screens take the colors of the stylesheet in use: the one of the
// page on screen, or else the general one.
function syncChrome() {
  const page = !panel && tab?.page ? tab.frame.contentDocument : null;
  const doc = page?.querySelector('main') ? page : configDoc;
  if (!doc.body || (doc === configDoc && !$('theme-css').textContent)) return;
  const styleOf = (node) => doc.defaultView.getComputedStyle(node);
  const probe = doc.body.appendChild(Object.assign(doc.createElement('a'), { href: '#' }));
  const accent = styleOf(probe).color;
  probe.remove();
  const bg =
    [doc.body, doc.documentElement]
      .map((node) => styleOf(node).backgroundColor)
      .find((color) => color !== 'rgba(0, 0, 0, 0)') ?? (dark() ? '#17171a' : '#fff');
  const fg = styleOf(doc.body).color;
  const colors = {
    bg,
    fg,
    accent,
    soft: `color-mix(in srgb, ${fg} 6%, ${bg})`,
    line: `color-mix(in srgb, ${fg} 18%, ${bg})`,
  };
  for (const [name, value] of Object.entries(colors)) document.documentElement.style.setProperty(`--${name}`, value);
}

let styleRequest = 0;
// The settings use the stylesheet chosen for the pages.
async function styleSettings() {
  const request = ++styleRequest;
  const isDark = dark();
  let sheet;
  try {
    sheet = await invoke('style_sheet', { dark: isDark });
  } catch (error) {
    fail(error);
  }
  const css = sheet || (await defaultCss());
  if (request !== styleRequest) return; // a newer choice is on its way
  const root = configDoc.documentElement;
  root.dataset.theme = isDark ? 'dark' : 'light';
  root.setAttribute('color-mode', 'user');
  $('theme-css').textContent = forceScheme(css, isDark);
  // The save bar covers what scrolls under it with the background of the stylesheet.
  const background = [configDoc.body, root]
    .map((node) => getComputedStyle(node).backgroundColor)
    .find((color) => color !== 'rgba(0, 0, 0, 0)');
  root.style.setProperty('--app-bg', background ?? (isDark ? '#17171a' : '#fff'));
  syncChrome();
}

// With no CSS rule, pages use the bundled Pico.
async function defaultCss() {
  return (await fetch('vendor/pico.min.css')).text();
}

async function render(target) {
  const { page, frame } = target;
  const sheets = dark() ? page.css_dark : page.css_light;
  const css = (sheets.length ? sheets : [await defaultCss()]).map((s) => forceScheme(s, dark()));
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
  // `data-theme` is how some stylesheets (Pico) pick their colors.
  if (target.page !== page) return; // the tab moved on while this was being prepared
  // `color-mode` is what MVP.css wants before it follows the dark theme.
  frame.srcdoc = `<!doctype html><html data-theme="${dark() ? 'dark' : 'light'}" color-mode="user"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="script-src 'none'">
<style>mark[data-find] { background: #ffe066; color: #000; } mark[data-current] { background: #ff922b; }
/* Layout tables, as in search results, must fit a narrow screen. */
td + td, th + th { overflow-wrap: anywhere; }
img, video, iframe { max-width: 100%; } video, audio, iframe { display: block; margin: 8px 0; }
iframe { width: 100%; aspect-ratio: 16/9; border: 0; }</style>${styles}<body><main>${holder.innerHTML}</main></body>`;
}

// Shows where a link goes, as browsers do at the bottom of the window.
function showLink(url) {
  $('link-hint').textContent = url;
  $('link-hint').hidden = !url;
}

function hintLinks(doc) {
  const linkOf = (node) => node?.closest?.('a[href]');
  const enter = (event) => {
    const link = linkOf(event.target);
    if (link) showLink(link.getAttribute('href'));
  };
  const leave = (event) => {
    if (linkOf(event.target) && linkOf(event.target) !== linkOf(event.relatedTarget)) showLink('');
  };
  doc.addEventListener('mouseover', enter);
  doc.addEventListener('mouseout', leave);
  doc.addEventListener('focusin', enter);
  doc.addEventListener('focusout', leave);
}

// Links stay inside the app: each one goes through Blood.
function wireFrame(owner) {
  const doc = owner.frame.contentDocument;
  if (!doc?.body) return;
  // Keys pressed inside the page do not reach the outer document.
  doc.addEventListener('keydown', onKey);
  hintLinks(doc);
  handleSideButtons(doc);
  handleMenus(doc, owner);
  if (owner === tab) {
    syncChrome();
    marks = [];
    if (!$('findbar').hidden) search();
  }
  const follow = (event) => {
    const link = event.target.closest?.('a[href]');
    if (!link) return;
    event.preventDefault();
    const href = link.getAttribute('href');
    if (!/^https?:/i.test(href)) return;
    // Ctrl+click and middle click open a tab behind the current one.
    if (event.ctrlKey || event.metaKey || event.button === 1) newTab(href, true);
    else open(href, undefined, owner);
  };
  doc.addEventListener('click', follow);
  doc.addEventListener('auxclick', (event) => {
    if (event.button === 1) follow(event);
  });
}

// The menu of the right button, or of holding a link on a touch screen.
function closeMenu() {
  if ($('menu').hidden) return;
  $('menu').hidden = true;
  syncBackListener();
}

function openMenu(items, x, y) {
  const menu = $('menu');
  menu.replaceChildren(
    ...items.map(([label, act, disabled]) => {
      const button = Object.assign(document.createElement('button'), { textContent: t(label), disabled: !!disabled });
      button.setAttribute('role', 'menuitem');
      button.addEventListener('click', () => {
        closeMenu();
        act();
      });
      return button;
    }),
  );
  menu.hidden = false;
  // Kept inside the window.
  menu.style.left = `${Math.max(4, Math.min(x, innerWidth - menu.offsetWidth - 4))}px`;
  menu.style.top = `${Math.max(4, Math.min(y, innerHeight - menu.offsetHeight - 4))}px`;
  if (!onAndroid) menu.querySelector('button:not(:disabled)')?.focus(); // for the keyboard
  syncBackListener();
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    status(t('copied'));
  } catch (error) {
    fail(error);
  }
}

function linkItems(url, text, owner) {
  return [
    ['open_link', () => open(url, undefined, owner)],
    ['open_new_tab', () => newTab(url)],
    ['open_background', () => newTab(url, true)],
    ['copy_link', () => copyText(url)],
    ['favorite', () => addFavorite(url, text || new URL(url).hostname), data.favorites.some((f) => f.url === url)],
    ['download_md', () => download(url, 'md')],
  ];
}

const pageItems = () => [
  ['back', goBack],
  ['forward', goForward, !tab.forward.length],
  ['reload', () => open(tab.page.url, 'reload', tab, true)],
  ['find', openFind],
];

function onContextMenu(event, owner) {
  const doc = event.target.ownerDocument;
  const link = event.target.closest?.('a[href]');
  const href = link?.getAttribute('href');
  let items;
  if (link && /^https?:/i.test(href)) items = linkItems(href, link.textContent.trim(), owner);
  // Elsewhere the system menu stays where it is needed: to copy, paste or select text.
  else if (
    !onAndroid &&
    tab.page &&
    !panel &&
    !event.target.closest?.('input, textarea') &&
    !String(doc.getSelection())
  )
    items = pageItems();
  else return;
  event.preventDefault();
  // Inside a frame, the pointer is counted from the corner of the frame.
  const offset = doc.defaultView.frameElement?.getBoundingClientRect() ?? { left: 0, top: 0 };
  openMenu(items, event.clientX + offset.left, event.clientY + offset.top);
}

// Also closes the menu when the press lands elsewhere.
function handleMenus(doc, owner) {
  doc.addEventListener('contextmenu', (event) => onContextMenu(event, owner ?? tab));
  doc.addEventListener('pointerdown', (event) => {
    if (!$('menu').contains(event.target)) closeMenu();
  });
  doc.addEventListener('scroll', closeMenu, true);
}

// An address that is only a player (a media file or a known embed) needs no Markdown.
function playerPage(input) {
  const url = input.trim();
  if (!mediaKind(url, location.protocol.startsWith('http'))) return null;
  return { url, markdown: `<${new URL(url).href}>`, css_light: [], css_dark: [], warnings: [] };
}

// `move` is 'back' or 'forward' when walking the history of the tab, or 'reload'.
// `reload` asks for a fresh copy instead of the cached page.
async function open(input, move, target = tab, reload = false) {
  const current = ++target.request;
  const setStatus = (text) => {
    target.status = text;
    if (target === tab) status(text);
  };
  setStatus(t('loading'));
  $('address').blur(); // closes the on-screen keyboard
  try {
    const result = playerPage(input) ?? (await invoke('open_page', { input, reload }));
    if (current !== target.request) return; // a newer request took over
    if (move === 'back') {
      target.back.pop();
      if (target.page) target.forward.push(target.page.url);
    } else {
      if (move === 'forward') target.forward.pop();
      else if (move !== 'reload') target.forward = [];
      if (target.page && move !== 'reload') target.back.push(target.page.url);
    }
    target.page = result;
    target.status = result.warnings.map((w) => translate(lang, w)).join('\n');
    if (target === tab) {
      closeFind();
      panel = '';
    }
    if (!move) record(result);
    refresh();
    await render(target);
  } catch (error) {
    if (current === target.request) setStatus(translate(lang, String(error)));
  }
}

function updateStar() {
  const saved = tab.page && data.favorites.some((f) => f.url === tab.page.url);
  $('star').innerHTML = useIcon(saved ? 'star_fill1' : 'star');
}

function renderFavorites() {
  $('favorites').replaceChildren(
    ...data.favorites.map((favorite) => {
      const item = document.createElement('li');
      const link = Object.assign(document.createElement('a'), { href: favorite.url, textContent: favorite.title });
      link.addEventListener('click', (e) => {
        e.preventDefault();
        open(favorite.url);
      });
      const remove = iconButton('close', t('remove'));
      remove.addEventListener('click', () => {
        data.favorites = data.favorites.filter((f) => f !== favorite);
        persist();
        refresh();
      });
      item.append(link, remove);
      return item;
    }),
  );
  $('empty').hidden = data.favorites.length > 0;
}

// Going back to the start screen keeps the page ahead; the home button keeps it behind.
function home(goingBack = false) {
  tab.request++;
  if (tab.page && goingBack) tab.forward.push(tab.page.url);
  else if (tab.page) {
    tab.back.push(tab.page.url);
    tab.forward = [];
  }
  tab.page = null;
  tab.status = '';
  tab.frame.removeAttribute('srcdoc'); // stops any media
  panel = '';
  closeFind();
  refresh();
}

const HISTORY_LIMIT = 1000;
let historyError = ''; // an unreadable history file is never overwritten

function saveHistory() {
  if (historyError) return fail(historyError);
  invoke('save_history', { history: visits }).catch(fail);
}

function record(page) {
  if (data.disable_history || historyError) return;
  // Reloading a page moves it to the top instead of repeating it.
  if (visits[0]?.url === page.url) visits.shift();
  visits.unshift({ title: titleOf(page), url: page.url, time: Date.now() });
  visits.length = Math.min(visits.length, HISTORY_LIMIT);
  saveHistory();
  if (panel === 'history') renderHistory();
}

function renderHistory() {
  $('visits').replaceChildren(
    ...visits.map((visit) => {
      const item = document.createElement('li');
      const link = Object.assign(document.createElement('a'), { href: visit.url });
      const detail = document.createElement('small');
      detail.textContent = `${new Date(visit.time).toLocaleString(lang)} · ${visit.url}`;
      link.append(visit.title, document.createElement('br'), detail);
      // A history entry always opens in a tab of its own.
      link.addEventListener('click', (e) => {
        e.preventDefault();
        newTab(visit.url);
      });
      const remove = iconButton('close', t('remove'));
      remove.addEventListener('click', () => {
        visits.splice(visits.indexOf(visit), 1);
        saveHistory();
        renderHistory();
      });
      item.append(link, remove);
      return item;
    }),
  );
  $('no-visits').hidden = visits.length > 0;
  $('clear-history').hidden = !visits.length;
}

$('history-button').addEventListener('click', () => {
  closeFind();
  panel = 'history';
  refresh();
});
$('clear-history').addEventListener('click', () => {
  visits = [];
  historyError = ''; // clearing is how a broken file is replaced
  saveHistory();
  renderHistory();
});

// Fills a select with preset names; `custom` is offered for values typed by hand.
function fillPresets(select, presets, chosen, custom) {
  select.replaceChildren(...presets.map((p, i) => new Option(p.name, i)));
  if (custom) select.append(new Option(t('custom'), ''));
  select.value = chosen < 0 ? '' : String(chosen);
}

const styleIndex = (light, dark) => STYLES.findIndex((s) => s.light === light && s.dark === dark);

function showCustomSearch() {
  $('custom-search').hidden = $('engine').value !== ''; // '' is the "Custom" option
}

// A rule is collapsed under its pattern; a new one starts open.
function addRule(rule = {}, open = false) {
  const node = configDoc.importNode($('rule').content.firstElementChild, true);
  for (const field of node.querySelectorAll('[name]')) {
    if (field.type === 'checkbox') field.checked = !!rule[field.name];
    else field.value = rule[field.name] ?? '';
  }
  for (const label of node.querySelectorAll('[data-i18n]')) label.textContent = t(label.dataset.i18n);
  node.open = open;
  const pattern = node.querySelector('[name="pattern"]');
  const name = () => {
    node.querySelector('summary').textContent = pattern.value.trim() || t('new_rule');
  };
  pattern.addEventListener('input', name);
  name();
  const preset = node.querySelector('[data-preset]');
  const [light, dark_] = ['css_light', 'css_dark'].map((name) => node.querySelector(`[name="${name}"]`));
  fillPresets(
    preset,
    RULE_STYLES,
    RULE_STYLES.findIndex((s) => s.light === light.value && s.dark === dark_.value),
    true,
  );
  preset.addEventListener('change', () => {
    const chosen = RULE_STYLES[preset.value || -1];
    if (chosen) [light.value, dark_.value] = [chosen.light, chosen.dark];
  });
  // Icon buttons: the name is set here, since `data-i18n` would replace the icon with text.
  for (const [act, key] of [
    ['up', 'move_up'],
    ['down', 'move_down'],
  ]) {
    const button = node.querySelector(`[data-act="${act}"]`);
    button.title = t(key);
    button.setAttribute('aria-label', button.title);
  }
  $('rules').append(node);
}

$('rules').addEventListener('click', (event) => {
  const act = event.target.closest('[data-act]')?.dataset.act;
  if (!act) return;
  event.preventDefault();
  const box = event.target.closest('.rule');
  if (act === 'remove') box.remove();
  if (act === 'up') box.previousElementSibling?.before(box);
  if (act === 'down') box.nextElementSibling?.after(box);
});

function fillSettings() {
  $('search').value = data.search;
  const engine = data.search === DEFAULT_SEARCH ? '' : data.search;
  fillPresets(
    $('engine'),
    SEARCH_ENGINES,
    SEARCH_ENGINES.findIndex((e) => e.url === engine),
    true,
  );
  fillPresets(
    $('page-style'),
    STYLES,
    styleIndex(data.style_light, data.style_dark),
    styleIndex(data.style_light, data.style_dark) < 0,
  );
  $('language').value = data.language;
  $('keep-history').checked = !data.disable_history;
  $('keep-cache').checked = !data.disable_cache;
  $('cache-mb').value = data.cache_mb || 50;
  $('rules').replaceChildren();
  data.rules.forEach((rule) => addRule(rule));
  showCustomSearch();
}

$('export').addEventListener('click', async () => {
  try {
    if (await invoke('export_settings')) status(t('exported'));
  } catch (error) {
    fail(error);
  }
});

$('import').addEventListener('click', async () => {
  try {
    const imported = await invoke('import_settings');
    if (!imported) return;
    data = imported;
    loadError = ''; // a good file replaces an unreadable one
    applyLanguage();
    applyTheme();
    fillSettings();
    status(t('imported'));
  } catch (error) {
    fail(error);
  }
});

$('settings').addEventListener('click', () => {
  closeFind();
  fillSettings();
  panel = 'config';
  refresh();
});
$('clear-cache').addEventListener('click', () => {
  invoke('clear_cache').then(() => status(t('cache_cleared')), fail);
});
$('engine').addEventListener('change', () => {
  const chosen = SEARCH_ENGINES[$('engine').value || -1];
  if (chosen) $('search').value = chosen.url;
  showCustomSearch();
  if (!chosen) $('search').focus();
});
$('add-rule').addEventListener('click', () => addRule({}, true));
$('save-config').addEventListener('click', async () => {
  data.search = $('search').value.trim();
  const chosenStyle = STYLES[$('page-style').value || -1]; // none: keep the imported custom one
  if (chosenStyle) [data.style_light, data.style_dark] = [chosenStyle.light, chosenStyle.dark];
  data.language = $('language').value;
  data.disable_history = !$('keep-history').checked;
  data.disable_cache = !$('keep-cache').checked;
  // A whole number from 1 to 1024; anything else is the default.
  data.cache_mb = Math.min(Math.max(Math.trunc(Number($('cache-mb').value)) || 0, 0), 1024);
  data.rules = [...$('rules').children]
    .map((box) =>
      Object.fromEntries(
        [...box.querySelectorAll('[name]')].map((f) => [f.name, f.type === 'checkbox' ? f.checked : f.value.trim()]),
      ),
    )
    .filter((rule) => rule.pattern);
  if (await persist()) {
    applyLanguage();
    styleSettings();
    status(t('saved'));
  }
});

let marks = [];
let currentMark = 0;

function showMark(index) {
  marks[currentMark]?.removeAttribute('data-current');
  currentMark = marks.length ? (index + marks.length) % marks.length : 0;
  marks[currentMark]?.setAttribute('data-current', '');
  marks[currentMark]?.scrollIntoView({ block: 'center' });
  $('matches').textContent = $('needle').value ? `${marks.length ? currentMark + 1 : 0}/${marks.length}` : '';
}

function search() {
  const doc = tab.frame.contentDocument;
  if (!doc?.body) return;
  marks = markMatches(doc, $('needle').value);
  currentMark = 0;
  showMark(0);
}

function openFind() {
  if (panel || !tab.page) return;
  $('findbar').hidden = false;
  $('needle').focus();
  $('needle').select();
  search();
  syncBackListener();
}

function closeFind() {
  $('findbar').hidden = true;
  const doc = tab?.frame.contentDocument;
  if (doc?.body) clearMarks(doc);
  marks = [];
  syncBackListener();
}

// One step back: a panel, then the pages of the tab, then its start screen.
function goBack() {
  if (panel) {
    panel = '';
    refresh();
  } else if (tab.back.length) open(tab.back.at(-1), 'back');
  else if (tab.page) home(true);
}

function goForward() {
  if (tab.forward.length) open(tab.forward.at(-1), 'forward');
}

// Back and forward buttons on the side of a mouse.
function onSideButton(event) {
  if (event.button !== 3 && event.button !== 4) return;
  event.preventDefault(); // the webview must not walk its own history
  if (event.type === 'mouseup') (event.button === 3 ? goBack : goForward)();
}

function handleSideButtons(doc) {
  doc.addEventListener('mousedown', onSideButton);
  doc.addEventListener('mouseup', onSideButton);
}

// The Android back gesture or button. While it is listened to, Android never leaves the app,
// so the listener exists only while there is somewhere to go back to.
const onAndroid = /Android/.test(navigator.userAgent);
let backListener = null;
let backQueue = Promise.resolve(); // registering is asynchronous: one change at a time

function onSystemBack() {
  if (!$('menu').hidden) closeMenu();
  else if (!$('findbar').hidden) closeFind();
  else goBack();
}

function syncBackListener() {
  if (!onAndroid) return;
  backQueue = backQueue
    .then(async () => {
      const wanted = !$('menu').hidden || !$('findbar').hidden || !$('back').disabled;
      if (wanted && !backListener) backListener = await window.__TAURI__.app.onBackButtonPress(onSystemBack);
      else if (!wanted && backListener) {
        const listener = backListener;
        backListener = null;
        await listener.unregister();
      }
    })
    .catch(fail);
}

function onKey(event) {
  const command = event.ctrlKey || event.metaKey;
  const key = event.key.toLowerCase();
  if (key === 'escape' && !$('menu').hidden) {
    closeMenu();
  } else if ((event.altKey && key === 'arrowleft') || key === 'browserback') {
    event.preventDefault();
    goBack();
  } else if ((event.altKey && key === 'arrowright') || key === 'browserforward') {
    event.preventDefault();
    goForward();
  } else if (command && key === 't') {
    event.preventDefault();
    newTab();
  } else if (command && key === 'w') {
    event.preventDefault();
    closeTab(tab);
  } else if (event.ctrlKey && key === 'tab') {
    event.preventDefault();
    select(tabs[(tabs.indexOf(tab) + (event.shiftKey ? tabs.length - 1 : 1)) % tabs.length]);
  } else if (command && key === 'f') {
    event.preventDefault();
    openFind();
  } else if (key === 'escape' && !$('findbar').hidden) {
    closeFind();
  } else if (key === 'enter' && event.shiftKey && event.target === $('needle')) {
    event.preventDefault();
    showMark(currentMark - 1);
  }
}

document.addEventListener('keydown', onKey);
$('find').addEventListener('click', openFind);
$('needle').addEventListener('input', search);
$('findbar').addEventListener('submit', (e) => {
  e.preventDefault();
  showMark(currentMark + 1);
});
$('find-previous').addEventListener('click', () => showMark(currentMark - 1));
$('find-close').addEventListener('click', closeFind);

$('bar').addEventListener('submit', (e) => {
  e.preventDefault();
  open($('address').value, undefined, tab, true);
});
$('home').addEventListener('click', () => home());
$('back').addEventListener('click', goBack);
$('forward').addEventListener('click', goForward);
$('theme').addEventListener('click', () => {
  data.theme = dark() ? 'light' : 'dark';
  persist();
  applyTheme();
});
system.addEventListener('change', applyTheme);

$('star').addEventListener('click', () => {
  const { page } = tab;
  const saved = data.favorites.findIndex((f) => f.url === page.url);
  if (saved >= 0) data.favorites.splice(saved, 1);
  else data.favorites.push({ url: page.url, title: titleOf(page) });
  persist();
  updateStar();
});

function addFavorite(url, title) {
  data.favorites.push({ url, title });
  persist();
  refresh();
}

async function download(url, format) {
  status(t('downloading'));
  try {
    const saved = await invoke('download', { url, format });
    status(saved ? `${t('saved_at')} ${saved}` : ''); // empty when the save dialog is cancelled
  } catch (error) {
    fail(error);
  }
}

$('download').addEventListener('change', () => {
  const format = $('download').value;
  $('download').value = '';
  if (format) download(tab.page.url, format);
});

hintLinks(document); // favorites and history
handleSideButtons(document);
handleMenus(document);
handleMenus(configDoc);
addEventListener('resize', closeMenu);
// Keys and side buttons pressed in the settings stay in their document.
configDoc.addEventListener('keydown', onKey);
handleSideButtons(configDoc);
newTab();
applyLanguage();
invoke('load_history').then(
  (loaded) => {
    visits = visits.concat(loaded); // newest first
    if (panel === 'history') renderHistory();
  },
  (e) => {
    historyError = String(e);
    fail(e);
  },
);
invoke('load').then(
  (loaded) => {
    data = loaded;
    applyLanguage();
    applyTheme();
    refresh();
  },
  (e) => {
    loadError = String(e);
    tab.status = translate(lang, loadError);
    refresh();
  },
);
