// The app scripts need a browser to run, but they can be compiled. They share one global scope, so
// compiling them together also finds a name declared twice.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');

test('the scripts of the page compile together', () => {
  const html = fs.readFileSync(`${__dirname}/index.html`, 'utf8');
  const own = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]).filter((src) => !src.startsWith('vendor/'));
  const listed = own.filter((src) => src.startsWith('app/')).map((src) => src.slice(4));
  assert.deepEqual(listed.sort(), fs.readdirSync(`${__dirname}/app`).sort(), 'every file of app/ is in the page');
  assert.doesNotThrow(() => new vm.Script(own.map((src) => fs.readFileSync(`${__dirname}/${src}`, 'utf8')).join('\n')));
});
