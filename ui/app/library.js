// Favorites and browsing history.
function updateStar() {
  const saved = tab.page && data.favorites.some((f) => f.url === tab.page.url);
  $('star').innerHTML = useIcon(saved ? 'star_fill1' : 'star');
}

function renderFavorites() {
  setChildren(
    $('favorites'),
    data.favorites.map((favorite) => {
      const item = document.createElement('li');
      const link = Object.assign(document.createElement('a'), { href: favorite.url, textContent: favorite.title });
      link.addEventListener('click', (e) => {
        e.preventDefault();
        open(favorite.url);
      });
      const remove = iconButton('close', t('remove'));
      remove.addEventListener('click', () => {
        data.favorites = data.favorites.filter((f) => f !== favorite);
        persist();
        refresh();
      });
      item.append(link, remove);
      return item;
    })
  );
  $('empty').hidden = data.favorites.length > 0;
}

const HISTORY_LIMIT = 1000;

let historyError = ''; // an unreadable history file is never overwritten

function saveHistory() {
  if (historyError) return fail(historyError);
  invoke('save_history', { history: visits }).catch(fail);
}

function record(page) {
  if (data.disable_history || historyError) return;
  // Reloading a page moves it to the top instead of repeating it.
  if (visits[0] && visits[0].url === page.url) visits.shift();
  visits.unshift({ title: titleOf(page), url: page.url, time: Date.now() });
  visits.length = Math.min(visits.length, HISTORY_LIMIT);
  saveHistory();
  if (panel === 'history') renderHistory();
}

function renderHistory() {
  setChildren(
    $('visits'),
    visits.map((visit) => {
      const item = document.createElement('li');
      const link = Object.assign(document.createElement('a'), { href: visit.url });
      const detail = document.createElement('small');
      detail.textContent = `${new Date(visit.time).toLocaleString(lang)} · ${visit.url}`;
      link.append(visit.title, document.createElement('br'), detail);
      // A history entry always opens in a tab of its own.
      link.addEventListener('click', (e) => {
        e.preventDefault();
        newTab(visit.url);
      });
      const remove = iconButton('close', t('remove'));
      remove.addEventListener('click', () => {
        visits.splice(visits.indexOf(visit), 1);
        saveHistory();
        renderHistory();
      });
      item.append(link, remove);
      return item;
    })
  );
  $('no-visits').hidden = visits.length > 0;
  $('clear-history').hidden = !visits.length;
}

$('history-button').addEventListener('click', () => {
  closeFind();
  panel = 'history';
  refresh();
});

$('clear-history').addEventListener('click', () => {
  visits = [];
  historyError = ''; // clearing is how a broken file is replaced
  saveHistory();
  renderHistory();
});

function addFavorite(url, title) {
  data.favorites.push({ url, title });
  persist();
  refresh();
}
