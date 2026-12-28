// Turns the Markdown of a page into its document and wires its links.
function render(target) {
  const { page } = target;
  const sheets = dark() ? page.css_dark : page.css_light;
  const chosen = sheets.length ? Promise.resolve(sheets) : defaultCss().then((css) => [css]);
  return chosen.then((css) =>
    draw(
      target,
      page,
      css.map((s) => forceScheme(s, dark()))
    )
  );
}

function draw(target, page, css) {
  const { frame } = target;
  const body = DOMPurify.sanitize(md.render(page.markdown), { RETURN_DOM_FRAGMENT: true });
  for (const link of body.querySelectorAll('a[href]')) {
    const kind = mediaKind(link.getAttribute('href'), location.protocol.startsWith('http'));
    if (!kind) continue;
    const player = document.createElement(kind);
    player.src = link.href;
    if (kind === 'iframe') {
      player.allow = 'fullscreen; encrypted-media';
      player.title = link.textContent;
      player.referrerPolicy = 'strict-origin-when-cross-origin';
    } else {
      player.controls = true;
      player.preload = 'metadata';
    }
    link.before(player);
  }
  const holder = document.createElement('div');
  holder.append(body);
  const styles = css.map((s) => `<style>${s.replace(/<\/style/gi, '<\\/style')}</style>`).join('');
  // `data-theme` is how some stylesheets (Pico) pick their colors.
  if (target.page !== page) return; // the tab moved on while this was being prepared
  // `color-mode` is what MVP.css wants before it follows the dark theme.
  frame.srcdoc = `<!doctype html><html data-theme="${dark() ? 'dark' : 'light'}" color-mode="user"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="script-src 'none'">
<style>mark[data-find] { background: #ffe066; color: #000; } mark[data-current] { background: #ff922b; }
/* Layout tables, as in search results, must fit a narrow screen. */
td + td, th + th { overflow-wrap: anywhere; }
img, video, iframe { max-width: 100%; } video, audio, iframe { display: block; margin: 8px 0; }
iframe { width: 100%; aspect-ratio: 16/9; border: 0; }</style>${styles}<body><main>${holder.innerHTML}</main></body>`;
}

// Shows where a link goes, as browsers do at the bottom of the window.
function showLink(url) {
  $('link-hint').textContent = url;
  $('link-hint').hidden = !url;
}

function hintLinks(doc) {
  const linkOf = (node) => closest(node, 'a[href]');
  const enter = (event) => {
    const link = linkOf(event.target);
    if (link) showLink(link.getAttribute('href'));
  };
  const leave = (event) => {
    if (linkOf(event.target) && linkOf(event.target) !== linkOf(event.relatedTarget)) showLink('');
  };
  doc.addEventListener('mouseover', enter);
  doc.addEventListener('mouseout', leave);
  doc.addEventListener('focusin', enter);
  doc.addEventListener('focusout', leave);
}

// Links stay inside the app: each one goes through Blood.
function wireFrame(owner) {
  const doc = owner.frame.contentDocument;
  if (!doc || !doc.body) return;
  // Keys pressed inside the page do not reach the outer document.
  doc.addEventListener('keydown', onKey);
  hintLinks(doc);
  handleSideButtons(doc);
  handleMenus(doc, owner);
  if (owner === tab) {
    syncChrome();
    marks = [];
    if (!$('findbar').hidden) search();
  }
  const follow = (event) => {
    const link = closest(event.target, 'a[href]');
    if (!link) return;
    event.preventDefault();
    const href = link.getAttribute('href');
    if (!/^https?:/i.test(href)) return;
    // Ctrl+click and middle click open a tab behind the current one.
    if (event.ctrlKey || event.metaKey || event.button === 1) newTab(href, true);
    else open(href, undefined, owner);
  };
  doc.addEventListener('click', follow);
  doc.addEventListener('auxclick', (event) => {
    if (event.button === 1) follow(event);
  });
}
