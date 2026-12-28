// Find in page: wraps each match in <mark>, which behaves the same in every WebView.
function clearMarks(doc) {
  for (const mark of doc.querySelectorAll('mark[data-find]')) {
    const parent = mark.parentNode;
    mark.replaceWith(...mark.childNodes);
    parent.normalize();
  }
}

// Start offsets of each case-insensitive match. Compared char by char so offsets stay valid.
function matchOffsets(text, needle) {
  const fold = (s) => Array.from({ length: s.length }, (_, i) => s[i].toLowerCase()[0]).join('');
  const haystack = fold(text);
  const wanted = fold(needle);
  const found = [];
  for (let at = haystack.indexOf(wanted); wanted && at >= 0; at = haystack.indexOf(wanted, at + wanted.length)) {
    found.push(at);
  }
  return found;
}

function markMatches(doc, needle) {
  clearMarks(doc);
  const walker = doc.createTreeWalker(doc.body, 4 /* text nodes */);
  const nodes = [];
  while (walker.nextNode()) {
    if (!walker.currentNode.parentElement.closest('style, script')) nodes.push(walker.currentNode);
  }
  const marks = [];
  for (const node of nodes) {
    // From the last match to the first, so earlier offsets do not move.
    const inNode = matchOffsets(node.data, needle)
      .reverse()
      .map((at) => {
        const match = node.splitText(at);
        match.splitText(needle.length);
        const mark = doc.createElement('mark');
        mark.dataset.find = '';
        match.replaceWith(mark);
        mark.append(match);
        return mark;
      });
    marks.push(...inNode.reverse());
  }
  return marks;
}
if (typeof module !== 'undefined') module.exports = { matchOffsets };
