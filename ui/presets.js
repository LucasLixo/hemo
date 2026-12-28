// Ready-made search engines and classless stylesheets. An empty value is the built-in default.
const SEARCH_ENGINES = [
  // Only engines that answer Blood Browser with results, not with a CAPTCHA (checked 2026-12).
  { name: 'DuckDuckGo Lite', url: '' },
  { name: 'DuckDuckGo', url: 'https://html.duckduckgo.com/html/?q=%s' },
  { name: 'Brave Search', url: 'https://search.brave.com/search?q=%s' },
  { name: 'Bing', url: 'https://www.bing.com/search?q=%s' },
  { name: 'Yahoo', url: 'https://search.yahoo.com/search?p=%s' },
  { name: 'Ecosia', url: 'https://www.ecosia.org/search?q=%s' },
  { name: 'Wikipedia', url: 'https://en.wikipedia.org/w/index.php?search=%s' },
  { name: 'Wiby', url: 'https://wiby.me/?q=%s' },
];

// The default written out, as older settings may hold it.
const DEFAULT_SEARCH = 'https://lite.duckduckgo.com/lite/?q=%s';

// By IP address, so that reaching the server needs no lookup. Quad9 only offers DNS over HTTPS on
// HTTP/2, which the app does not speak: its preset is plain DNS.
const DNS_SERVERS = [
  { name: 'Cloudflare', url: 'https://1.1.1.1/dns-query' },
  { name: 'Google', url: 'https://8.8.8.8/dns-query' },
  { name: 'Quad9 (unencrypted)', url: '9.9.9.9' },
  { name: 'AdGuard', url: 'https://94.140.14.14/dns-query' },
];

const CDN = 'https://cdn.jsdelivr.net/npm/';
// Pico and classless entries of https://github.com/troxler/awesome-css-frameworks. Pico ships with the app.
const style = (name, light, dark = light) => ({ name, light: CDN + light, dark: CDN + dark });
const STYLES = [
  { name: 'Pico', light: '', dark: '' },
  style('Water.css', 'water.css@2.1.1/out/light.min.css', 'water.css@2.1.1/out/dark.min.css'),
  style('MVP.css', 'mvp.css@1.18.0/mvp.css'),
  style('Sakura', 'sakura.css@1.5.1/css/sakura.css', 'sakura.css@1.5.1/css/sakura-dark.css'),
  style('Simple.css', 'simpledotcss@2.3.10/simple.min.css'),
  style('Tacit (light only)', 'tacit-css@1.9.7/dist/tacit-css.min.css'),
];

// A rule names its stylesheet: an empty one means the general style, which may not be Pico.
const RULE_STYLES = [style('Pico', '@picocss/pico@2.1.1/css/pico.classless.min.css'), ...STYLES.slice(1)];

// Some stylesheets follow the system theme; this makes them follow the theme of the app.
function forceScheme(css, dark) {
  return css.replace(/\(\s*prefers-color-scheme\s*:\s*(dark|light)\s*\)/gi, (_, scheme) =>
    (scheme.toLowerCase() === 'dark') === dark ? '(min-width: 0px)' : '(min-width: 1000000px)'
  );
}

if (typeof module !== 'undefined')
  module.exports = { DNS_SERVERS, SEARCH_ENGINES, DEFAULT_SEARCH, STYLES, RULE_STYLES, forceScheme };
