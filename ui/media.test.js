const test = require('node:test');
const assert = require('node:assert');
const { mediaKind } = require('./media.js');

test('detects media', () => {
  assert.equal(mediaKind('https://a.com/v.MP4?x=1'), 'video');
  assert.equal(mediaKind('https://a.com/s.mp3'), 'audio');
  assert.equal(mediaKind('https://www.youtube.com/embed/abc'), 'iframe');
  assert.equal(mediaKind('https://www.youtube.com/embed/abc', false), null);
  assert.equal(mediaKind('https://www.blogger.com/video.g?token=x'), 'iframe');
  assert.equal(mediaKind('https://www.blogger.com/post'), null);
  assert.equal(mediaKind('https://evil.com/embed/abc'), null);
  assert.equal(mediaKind('javascript:alert(1)//.mp4'), null);
});
