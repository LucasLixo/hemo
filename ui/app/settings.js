// The settings screen: presets, rules and backup.
// Fills a select with preset names; `custom` is offered for values typed by hand.
function fillPresets(select, presets, chosen, custom) {
  setChildren(
    select,
    presets.map((p, i) => new Option(p.name, i))
  );
  if (custom) select.append(new Option(t('custom'), ''));
  select.value = chosen < 0 ? '' : String(chosen);
}

const styleIndex = (light, dark) => STYLES.findIndex((s) => s.light === light && s.dark === dark);

function showCustomSearch() {
  $('custom-search').hidden = $('engine').value !== ''; // '' is the "Custom" option
}

function showDnsOptions() {
  $('dns-options').hidden = !$('dns-enabled').checked;
}

// A button that checks a server, and writes beside it what was found.
function connectionTest(button, output, command, argument, found) {
  $(button).addEventListener('click', () => {
    const result = $(output);
    result.textContent = t('loading');
    invoke(command, argument()).then(
      (value) => {
        result.textContent = found(value);
      },
      (error) => {
        result.textContent = translate(lang, String(error));
      }
    );
  });
}

function showFlareOptions() {
  $('flare-options').hidden = !$('flare-enabled').checked;
}

// A rule is collapsed under its pattern; a new one starts open.
function addRule(rule = {}, open = false) {
  const node = configDoc.importNode($('rule').content.firstElementChild, true);
  for (const field of node.querySelectorAll('[name]')) {
    if (field.type === 'checkbox') field.checked = !!rule[field.name];
    else field.value = rule[field.name] || '';
  }
  for (const label of node.querySelectorAll('[data-i18n]')) label.textContent = t(label.dataset.i18n);
  node.open = open;
  const pattern = node.querySelector('[name="pattern"]');
  const name = () => {
    node.querySelector('summary').textContent = pattern.value.trim() || t('new_rule');
  };
  pattern.addEventListener('input', name);
  name();
  const preset = node.querySelector('[data-preset]');
  const [light, dark_] = ['css_light', 'css_dark'].map((name) => node.querySelector(`[name="${name}"]`));
  fillPresets(
    preset,
    RULE_STYLES,
    RULE_STYLES.findIndex((s) => s.light === light.value && s.dark === dark_.value),
    true
  );
  preset.addEventListener('change', () => {
    const chosen = RULE_STYLES[preset.value || -1];
    if (chosen) [light.value, dark_.value] = [chosen.light, chosen.dark];
  });
  // Icon buttons: the name is set here, since `data-i18n` would replace the icon with text.
  for (const [act, key] of [
    ['up', 'move_up'],
    ['down', 'move_down'],
  ]) {
    const button = node.querySelector(`[data-act="${act}"]`);
    button.title = t(key);
    button.setAttribute('aria-label', button.title);
  }
  $('rules').append(node);
}

$('rules').addEventListener('click', (event) => {
  const button = closest(event.target, '[data-act]');
  const act = button && button.dataset.act;
  if (!act) return;
  event.preventDefault();
  const box = event.target.closest('.rule');
  if (act === 'remove') box.remove();
  if (act === 'up' && box.previousElementSibling) box.previousElementSibling.before(box);
  if (act === 'down' && box.nextElementSibling) box.nextElementSibling.after(box);
});

function fillSettings() {
  $('search').value = data.search;
  const engine = data.search === DEFAULT_SEARCH ? '' : data.search;
  fillPresets(
    $('engine'),
    SEARCH_ENGINES,
    SEARCH_ENGINES.findIndex((e) => e.url === engine),
    true
  );
  fillPresets(
    $('page-style'),
    STYLES,
    styleIndex(data.style_light, data.style_dark),
    styleIndex(data.style_light, data.style_dark) < 0
  );
  $('language').value = data.language;
  $('keep-history').checked = !data.disable_history;
  $('keep-cache').checked = !data.disable_cache;
  $('cache-mb').value = data.cache_mb || 50;
  $('dns-enabled').checked = data.dns_enabled;
  $('dns-server').value = data.dns_server || DNS_SERVERS[0].url;
  const server = DNS_SERVERS.findIndex((s) => s.url === $('dns-server').value);
  fillPresets($('dns-preset'), DNS_SERVERS, server, true);
  $('dns-result').textContent = '';
  showDnsOptions();
  $('flare-enabled').checked = data.flare_enabled;
  $('flare-url').value = data.flare_url;
  $('flare-result').textContent = '';
  showFlareOptions();
  $('rules').textContent = '';
  data.rules.forEach((rule) => addRule(rule));
  showCustomSearch();
}

$('export').addEventListener('click', () => {
  invoke('export_settings').then((exported) => exported && status(t('exported')), fail);
});

$('import').addEventListener('click', () => {
  invoke('import_settings')
    .then((imported) => {
      if (!imported) return;
      data = imported;
      loadError = ''; // a good file replaces an unreadable one
      applyLanguage();
      applyTheme();
      fillSettings();
      status(t('imported'));
    })
    .catch(fail);
});

$('settings').addEventListener('click', () => {
  closeFind();
  fillSettings();
  panel = 'config';
  refresh();
});

$('clear-cache').addEventListener('click', () => {
  invoke('clear_cache').then(() => status(t('cache_cleared')), fail);
});

$('engine').addEventListener('change', () => {
  const chosen = SEARCH_ENGINES[$('engine').value || -1];
  if (chosen) $('search').value = chosen.url;
  showCustomSearch();
  if (!chosen) $('search').focus();
});

$('flare-enabled').addEventListener('change', showFlareOptions);

connectionTest(
  'flare-test',
  'flare-result',
  'flare_test',
  () => ({ address: $('flare-url').value }),
  (version) => `${t('flare_connected')} ${version}`
);

$('dns-enabled').addEventListener('change', showDnsOptions);

$('dns-preset').addEventListener('change', () => {
  const chosen = DNS_SERVERS[$('dns-preset').value || -1];
  if (chosen) $('dns-server').value = chosen.url;
  else $('dns-server').focus();
});

$('dns-server').addEventListener('input', () => {
  $('dns-preset').value = '';
});

connectionTest(
  'dns-test',
  'dns-result',
  'dns_test',
  () => ({ server: $('dns-server').value }),
  (value) => value
);

$('add-rule').addEventListener('click', () => addRule({}, true));

$('save-config').addEventListener('click', () => {
  data.search = $('search').value.trim();
  const chosenStyle = STYLES[$('page-style').value || -1]; // none: keep the imported custom one
  if (chosenStyle) [data.style_light, data.style_dark] = [chosenStyle.light, chosenStyle.dark];
  data.language = $('language').value;
  data.disable_history = !$('keep-history').checked;
  data.disable_cache = !$('keep-cache').checked;
  // A whole number from 1 to 1024; anything else is the default.
  data.cache_mb = Math.min(Math.max(Math.trunc(Number($('cache-mb').value)) || 0, 0), 1024);
  data.dns_enabled = $('dns-enabled').checked;
  data.dns_server = $('dns-server').value.trim();
  data.flare_enabled = $('flare-enabled').checked;
  data.flare_url = $('flare-url').value.trim();
  data.rules = Array.from($('rules').children)
    .map((box) => {
      const rule = {};
      for (const f of box.querySelectorAll('[name]')) rule[f.name] = f.type === 'checkbox' ? f.checked : f.value.trim();
      return rule;
    })
    .filter((rule) => rule.pattern);
  persist().then((saved) => {
    if (!saved) return;
    applyLanguage();
    styleSettings();
    status(t('saved'));
  });
});
