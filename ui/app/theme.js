// Light and dark, and the colors taken from the stylesheet in use.
function applyTheme() {
  document.documentElement.dataset.theme = dark() ? 'dark' : 'light';
  for (const each of tabs) if (each.page) render(each);
  styleSettings();
}

// `part` of the first color over the second; computed colors are `rgb()` or `rgba()`. Done here
// because `color-mix()` is missing from older webviews.
function mix(over, under, part) {
  const channels = (color) => (color.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
  const top = channels(over);
  const mixed = channels(under).map((value, i) => Math.round(value + (top[i] - value) * part));
  return `rgb(${mixed.join(', ')})`;
}

// The toolbar and the app's own screens take the colors of the stylesheet in use: the one of the
// page on screen, or else the general one.
function syncChrome() {
  const page = !panel && tab && tab.page ? tab.frame.contentDocument : null;
  const doc = page && page.querySelector('main') ? page : configDoc;
  if (!doc.body || (doc === configDoc && !$('theme-css').textContent)) return;
  const styleOf = (node) => doc.defaultView.getComputedStyle(node);
  const probe = doc.body.appendChild(Object.assign(doc.createElement('a'), { href: '#' }));
  const accent = styleOf(probe).color;
  probe.remove();
  const bg =
    [doc.body, doc.documentElement]
      .map((node) => styleOf(node).backgroundColor)
      .find((color) => color !== 'rgba(0, 0, 0, 0)') || (dark() ? 'rgb(23, 23, 26)' : 'rgb(255, 255, 255)');
  const fg = styleOf(doc.body).color;
  const colors = {
    bg,
    fg,
    accent,
    soft: mix(fg, bg, 0.06),
    line: mix(fg, bg, 0.18),
  };
  for (const name of Object.keys(colors)) document.documentElement.style.setProperty(`--${name}`, colors[name]);
}

let styleRequest = 0;

// The settings use the stylesheet chosen for the pages.
function styleSettings() {
  const request = ++styleRequest;
  const isDark = dark();
  return invoke('style_sheet', { dark: isDark })
    .catch(fail)
    .then((sheet) => sheet || defaultCss())
    .then((css) => {
      if (request !== styleRequest) return; // a newer choice is on its way
      const root = configDoc.documentElement;
      root.dataset.theme = isDark ? 'dark' : 'light';
      root.setAttribute('color-mode', 'user');
      $('theme-css').textContent = forceScheme(css, isDark);
      // The save bar covers what scrolls under it with the background of the stylesheet.
      const background = [configDoc.body, root]
        .map((node) => getComputedStyle(node).backgroundColor)
        .find((color) => color !== 'rgba(0, 0, 0, 0)');
      root.style.setProperty('--app-bg', background || (isDark ? '#17171a' : '#fff'));
      syncChrome();
    });
}

// With no CSS rule, pages use the bundled Pico.
function defaultCss() {
  return fetch('vendor/pico.min.css').then((response) => response.text());
}
