// The find bar of the page on screen.
let marks = [];

let currentMark = 0;

function showMark(index) {
  marks[currentMark]?.removeAttribute('data-current');
  currentMark = marks.length ? (index + marks.length) % marks.length : 0;
  marks[currentMark]?.setAttribute('data-current', '');
  marks[currentMark]?.scrollIntoView({ block: 'center' });
  $('matches').textContent = $('needle').value ? `${marks.length ? currentMark + 1 : 0}/${marks.length}` : '';
}

function search() {
  const doc = tab.frame.contentDocument;
  if (!doc?.body) return;
  marks = markMatches(doc, $('needle').value);
  currentMark = 0;
  showMark(0);
}

function openFind() {
  if (panel || !tab.page) return;
  $('findbar').hidden = false;
  $('needle').focus();
  $('needle').select();
  search();
  syncBackListener();
}

function closeFind() {
  $('findbar').hidden = true;
  const doc = tab?.frame.contentDocument;
  if (doc?.body) clearMarks(doc);
  marks = [];
  syncBackListener();
}
