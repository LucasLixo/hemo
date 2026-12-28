// Opening addresses, going back and forward, and downloading.
// An address that is only a player (a media file or a known embed) needs no Markdown.
function playerPage(input) {
  const url = input.trim();
  if (!mediaKind(url, location.protocol.startsWith('http'))) return null;
  return { url, markdown: `<${new URL(url).href}>`, css_light: [], css_dark: [], warnings: [] };
}

// `move` is 'back' or 'forward' when walking the history of the tab, or 'reload'.
// `reload` asks for a fresh copy instead of the cached page.
function open(input, move, target = tab, reload = false) {
  const current = ++target.request;
  const setStatus = (text) => {
    target.status = text;
    if (target === tab) status(text);
  };
  setStatus(t('loading'));
  $('address').blur(); // closes the on-screen keyboard
  return new Promise((resolve) => resolve(playerPage(input) || invoke('open_page', { input, reload })))
    .then((result) => {
      if (current !== target.request) return undefined; // a newer request took over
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
      return render(target);
    })
    .catch((error) => {
      if (current === target.request) setStatus(translate(lang, String(error)));
    });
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

// One step back: a panel, then the pages of the tab, then its start screen.
function goBack() {
  if (panel) {
    panel = '';
    refresh();
  } else if (tab.back.length) open(tab.back[tab.back.length - 1], 'back');
  else if (tab.page) home(true);
}

function goForward() {
  if (tab.forward.length) open(tab.forward[tab.forward.length - 1], 'forward');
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
    .then(() => {
      const wanted = !$('menu').hidden || !$('findbar').hidden || !$('back').disabled;
      if (wanted && !backListener) {
        return window.__TAURI__.app.onBackButtonPress(onSystemBack).then((listener) => {
          backListener = listener;
        });
      }
      if (!wanted && backListener) {
        const listener = backListener;
        backListener = null;
        return listener.unregister();
      }
      return undefined;
    })
    .catch(fail);
}

function download(url, format) {
  status(t('downloading'));
  return invoke('download', { url, format }).then(
    (saved) => status(saved ? `${t('saved_at')} ${saved}` : ''), // empty when the save dialog is cancelled
    fail
  );
}
