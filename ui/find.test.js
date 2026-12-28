const test = require('node:test');
const assert = require('node:assert');
const { matchOffsets } = require('./find.js');

test('finds matches ignoring case', () => {
  assert.deepEqual(matchOffsets('Rust rust RUST', 'rust'), [0, 5, 10]);
  assert.deepEqual(matchOffsets('İa ação', 'AÇÃO'), [3]);
  assert.deepEqual(matchOffsets('aaaa', 'aa'), [0, 2]);
  assert.deepEqual(matchOffsets('abc', ''), []);
});
