// Light and dark, and the colors taken from the stylesheet in use.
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
