// Shared state, the two documents of the app, language and saving.
const { invoke } = window.__TAURI__.core;

// The settings screen is a document inside a frame, written once from its template.
const configDoc = document.getElementById('config').contentDocument;

configDoc.open();

configDoc.write('<!doctype html><meta charset="utf-8"><style id="theme-css"></style><body></body>');

configDoc.close();

for (const node of [document.getElementById('settings-view').content, document.querySelector('body > svg')]) {
  configDoc.body.append(configDoc.importNode(node, true));
}

const $ = (id) => document.getElementById(id) || configDoc.getElementById(id);
// The scripts stay within ES2015, so that older webviews can run them (ui/scripts.test.js checks it).
const closest = (node, selector) => (node && node.closest ? node.closest(selector) : null);
function setChildren(node, children) {
  node.textContent = '';
  for (const child of children) node.appendChild(child);
}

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
  flare_enabled: false,
  flare_url: '',
  dns_enabled: false,
  dns_server: '',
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

const persist = () => {
  if (loadError) {
    fail(loadError);
    return Promise.resolve(false);
  }
  return invoke('save', { data }).then(
    () => true,
    (error) => {
      fail(error);
      return false;
    }
  );
};
