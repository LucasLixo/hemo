// The menu of the right button, or of holding a link.
// The menu of the right button, or of holding a link on a touch screen.
function closeMenu() {
  if ($('menu').hidden) return;
  $('menu').hidden = true;
  syncBackListener();
}

function openMenu(items, x, y) {
  const menu = $('menu');
  setChildren(
    menu,
    items.map(([label, act, disabled]) => {
      const button = Object.assign(document.createElement('button'), { textContent: t(label), disabled: !!disabled });
      button.setAttribute('role', 'menuitem');
      button.addEventListener('click', () => {
        closeMenu();
        act();
      });
      return button;
    })
  );
  menu.hidden = false;
  // Kept inside the window.
  menu.style.left = `${Math.max(4, Math.min(x, innerWidth - menu.offsetWidth - 4))}px`;
  menu.style.top = `${Math.max(4, Math.min(y, innerHeight - menu.offsetHeight - 4))}px`;
  const first = onAndroid ? null : menu.querySelector('button:not(:disabled)');
  if (first) first.focus(); // for the keyboard
  syncBackListener();
}

function copyText(text) {
  return new Promise((resolve) => resolve(navigator.clipboard.writeText(text))).then(() => status(t('copied')), fail);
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
  const link = closest(event.target, 'a[href]');
  const href = link && link.getAttribute('href');
  let items;
  if (link && /^https?:/i.test(href)) items = linkItems(href, link.textContent.trim(), owner);
  // Elsewhere the system menu stays where it is needed: to copy, paste or select text.
  else if (!onAndroid && tab.page && !panel && !closest(event.target, 'input, textarea') && !String(doc.getSelection()))
    items = pageItems();
  else return;
  event.preventDefault();
  // Inside a frame, the pointer is counted from the corner of the frame.
  const frame = doc.defaultView.frameElement;
  const offset = frame ? frame.getBoundingClientRect() : { left: 0, top: 0 };
  openMenu(items, event.clientX + offset.left, event.clientY + offset.top);
}

// Also closes the menu when the press lands elsewhere.
function handleMenus(doc, owner) {
  doc.addEventListener('contextmenu', (event) => onContextMenu(event, owner || tab));
  doc.addEventListener('pointerdown', (event) => {
    if (!$('menu').contains(event.target)) closeMenu();
  });
  doc.addEventListener('scroll', closeMenu, true);
}
