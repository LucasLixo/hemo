const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const { MESSAGES, resolveLanguage, translate } = require('./i18n.js');

test('picks the language', () => {
  assert.equal(resolveLanguage('', ['pt-PT', 'en']), 'pt-BR');
  assert.equal(resolveLanguage('', ['es-AR']), 'es-ES');
  assert.equal(resolveLanguage('', ['fr-FR', 'de']), 'en');
  assert.equal(resolveLanguage('es-ES', ['pt-BR']), 'es-ES');
});

test('every language has every key used by the page', () => {
  const html = fs.readFileSync(`${__dirname}/index.html`, 'utf8');
  const used = [...html.matchAll(/data-i18n(?:-title|-placeholder)?="([^"]+)"/g)].map((m) => m[1]);
  for (const [language, messages] of Object.entries(MESSAGES)) {
    assert.deepEqual(Object.keys(messages).sort(), Object.keys(MESSAGES.en).sort(), language);
    for (const key of used) assert.ok(messages[key], `${language}: ${key}`);
  }
});

test('translates keys and keeps other text', () => {
  assert.equal(translate('pt-BR', 'err.invalid|x|y'), 'Endereço inválido: x|y');
  assert.equal(translate('en', 'blood-browser: dns_failed'), 'blood-browser: dns_failed');
});
