// The app scripts need a browser to run, but they can be compiled. They share one global scope, so
// compiling them together also finds a name declared twice.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const acorn = require('acorn');

test('the scripts of the page compile together', () => {
  const html = fs.readFileSync(`${__dirname}/index.html`, 'utf8');
  const own = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]).filter((src) => !src.startsWith('vendor/'));
  const listed = own.filter((src) => src.startsWith('app/')).map((src) => src.slice(4));
  assert.deepEqual(listed.sort(), fs.readdirSync(`${__dirname}/app`).sort(), 'every file of app/ is in the page');
  assert.doesNotThrow(() => new vm.Script(own.map((src) => fs.readFileSync(`${__dirname}/${src}`, 'utf8')).join('\n')));
});

// Older webviews: the code of the app, its libraries and the tools stays within ES2015.
test('every script is ES2015', () => {
  const dirs = [__dirname, `${__dirname}/app`, `${__dirname}/vendor`, `${__dirname}/../scripts`];
  const newer =
    /\.(at|flat|flatMap|padStart|padEnd|finally|replaceAll|replaceChildren)\(|Object\.(entries|values|fromEntries)\b|color-mix\(\$/;
  for (const dir of dirs.filter((d) => fs.existsSync(d))) {
    for (const file of fs.readdirSync(dir).filter((name) => /\.m?js$/.test(name) && !name.endsWith('.test.js'))) {
      const code = fs.readFileSync(path.join(dir, file), 'utf8');
      assert.doesNotThrow(() => acorn.parse(code, { ecmaVersion: 2015, allowHashBang: true }), file);
      if (!dir.endsWith('vendor')) assert.doesNotMatch(code, newer, file);
    }
  }
});
