// Keyboard, toolbar buttons and startup. Loaded last.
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

$('download').addEventListener('change', () => {
  const format = $('download').value;
  $('download').value = '';
  if (format) download(tab.page.url, format);
});

// Startup. Favorites and history are in the outer document; the settings have their own.
hintLinks(document);
handleSideButtons(document);
handleMenus(document);
handleMenus(configDoc);
handleSideButtons(configDoc);
addEventListener('resize', closeMenu);

// Keys and side buttons pressed in the settings stay in their document.
configDoc.addEventListener('keydown', onKey);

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
