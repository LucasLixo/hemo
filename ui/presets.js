// Ready-made search engines and classless stylesheets. An empty value is the built-in default.
const SEARCH_ENGINES = [
  // Only engines that answer Blood Browser with results, not with a CAPTCHA (checked 2026-12).
  { name: 'DuckDuckGo', url: '' },
  { name: 'DuckDuckGo Lite', url: 'https://lite.duckduckgo.com/lite/?q=%s' },
  { name: 'Brave Search', url: 'https://search.brave.com/search?q=%s' },
  { name: 'Bing', url: 'https://www.bing.com/search?q=%s' },
  { name: 'Yahoo', url: 'https://search.yahoo.com/search?p=%s' },
  { name: 'Ecosia', url: 'https://www.ecosia.org/search?q=%s' },
  { name: 'Wikipedia', url: 'https://en.wikipedia.org/w/index.php?search=%s' },
  { name: 'Wiby', url: 'https://wiby.me/?q=%s' },
];

const CDN = 'https://cdn.jsdelivr.net/npm/';
// From https://github.com/troxler/awesome-css-frameworks and Pico. Water.css ships with the app.
const style = (name, light, dark = light) => ({ name, light: CDN + light, dark: CDN + dark });
const STYLES = [
  { name: 'Water.css', light: '', dark: '' },
  style('MVP.css', 'mvp.css@1.18.0/mvp.css'),
  style('Pico', '@picocss/pico@2.1.1/css/pico.classless.min.css'),
  style('Sakura', 'sakura.css@1.5.1/css/sakura.css', 'sakura.css@1.5.1/css/sakura-dark.css'),
  style('Simple.css', 'simpledotcss@2.3.10/simple.min.css'),
  style('Tacit (light only)', 'tacit-css@1.9.7/dist/tacit-css.min.css'),
];

// Some stylesheets follow the system theme; this makes them follow the theme of the app.
function forceScheme(css, dark) {
  return css.replace(/\(\s*prefers-color-scheme\s*:\s*(dark|light)\s*\)/gi,
    (_, scheme) => ((scheme.toLowerCase() === 'dark') === dark ? '(min-width: 0px)' : '(min-width: 1000000px)'));
}

if (typeof module !== 'undefined') module.exports = { SEARCH_ENGINES, STYLES, forceScheme };
