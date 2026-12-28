const test = require('node:test');
const assert = require('node:assert');
const { SEARCH_ENGINES, STYLES, forceScheme } = require('./presets.js');

test('presets are well formed', () => {
  for (const { url } of SEARCH_ENGINES) assert.ok(url === '' || (url.startsWith('https://') && url.includes('%s')));
  assert.equal(new Set(STYLES.map((s) => s.name)).size, STYLES.length);
});

test('media queries follow the app theme', () => {
  const css = '@media (prefers-color-scheme: dark){a{}}@media screen and (prefers-color-scheme:light){b{}}';
  assert.equal(forceScheme(css, true), '@media (min-width: 0px){a{}}@media screen and (min-width: 1000000px){b{}}');
  assert.equal(forceScheme(css, false), '@media (min-width: 1000000px){a{}}@media screen and (min-width: 0px){b{}}');
});
