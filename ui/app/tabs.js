// Tabs, their names and which view is shown.
// The main heading names the page; section headings often come before it in menus.
const titleOf = (page) => {
  const heading = page.markdown.match(/^# +(.+)$/m) || page.markdown.match(/^#{2,3} +(.+)$/m);
  return (heading && heading[1].replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')) || new URL(page.url).hostname;
};

// A tab is named after what it shows: a screen of the app, or its page.
function tabTitle(each) {
  if (each === tab && panel) return t(panel === 'config' ? 'settings' : 'history');
  return each.page ? titleOf(each.page) : t('favorites');
}

function renderTabs() {
  if (!tab) return;
  const items = tabs.map((each) => {
    const item = document.createElement('div');
    item.className = each === tab ? 'tab active' : 'tab';
    const name = Object.assign(document.createElement('button'), {
      textContent: tabTitle(each),
      title: each === tab && panel ? '' : each.page ? each.page.url : '',
    });
    name.addEventListener('click', () => select(each));
    const close = iconButton('close', t('close_tab'));
    close.addEventListener('click', () => closeTab(each));
    item.append(name, close);
    return item;
  });
  const add = iconButton('add', t('new_tab'), 'new');
  add.addEventListener('click', () => newTab());
  setChildren($('tabs'), items.concat(add));
  const active = $('tabs').querySelector('.active');
  if (active) active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

// Brings the toolbar and the visible view in line with the active tab.
function refresh() {
  const view = panel || (tab.page ? 'page' : 'start');
  $('history').hidden = view !== 'history';
  $('start').hidden = view !== 'start';
  $('config').hidden = view !== 'config';
  // Inactive frames are only invisible: removing their layout would lose the scroll position.
  for (const each of tabs) each.frame.classList.toggle('inactive', !(view === 'page' && each === tab));
  $('star').disabled = $('download').disabled = $('find').disabled = view !== 'page';
  // Back is only useless on the start screen of a tab that never opened a page.
  $('back').disabled = view === 'start' && !tab.back.length;
  $('forward').disabled = !tab.forward.length;
  $('address').value = view === 'page' ? tab.page.url : '';
  if (view === 'start') renderFavorites();
  if (view === 'history') renderHistory();
  updateStar();
  closeMenu();
  syncBackListener();
  showLink('');
  renderTabs();
  syncChrome();
  status(tab.status);
}

function select(next) {
  closeFind();
  panel = '';
  tab = next;
  refresh();
}

function newTab(input, background = false) {
  const frame = document.createElement('iframe');
  frame.title = t('page');
  const created = { frame, page: null, back: [], forward: [], status: '', request: 0 };
  frame.addEventListener('load', () => wireFrame(created));
  $('frames').append(frame);
  tabs.push(created);
  if (background && tab) refresh();
  else select(created);
  if (input) open(input, undefined, created);
}

function closeTab(closed) {
  const index = tabs.indexOf(closed);
  closed.request++; // drops a load still in flight
  if (closed === tab) closeFind();
  closed.frame.remove();
  tabs.splice(index, 1);
  if (!tabs.length) newTab();
  else if (closed === tab) select(tabs[Math.min(index, tabs.length - 1)]);
  else refresh();
}
