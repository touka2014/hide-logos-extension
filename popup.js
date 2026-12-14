(() => {
  'use strict';
  const { normalizeHostname, matchSite, createSettingsStore, storageError } = globalThis.HideLogos;
  const store = createSettingsStore(chrome.storage);
  const $ = id => document.getElementById(id);
  const t = (key, substitutions) => chrome.i18n.getMessage(key, substitutions);
  document.documentElement.lang = t('languageCode');
  for (const element of document.querySelectorAll('[data-i18n]')) {
    element.textContent = t(element.dataset.i18n);
  }
  $('titleNote').textContent = t('titleNote', t('maskedTitle'));
  const siteInputs = [...document.querySelectorAll('[data-site-field]')];
  const globalInputs = [...document.querySelectorAll('[data-global-field]')];
  let tab = null;
  let hostname = '';
  let site = null;
  let snapshot = null;
  let pageAvailable = false;
  let paused = false;
  let busy = false;
  let viewRevision = 0;
  const selectors = new Map();

  // Read the same local styles Chromium injects. No second list of site selectors to maintain.
  async function pageRules(settings) {
    if (!settings.hideLogo) return [];
    const names = [site?.id, settings.genericRules && 'generic'].filter(Boolean);
    return Promise.all(names.map(async name => {
      if (!selectors.has(name)) {
        const css = await fetch('styles/' + name + '.css');
        if (!css.ok) throw new Error('styles');
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(await css.text());
        selectors.set(name, sheet.cssRules[0].selectorText);
      }
      return selectors.get(name);
    }));
  }

  function setStatus(text, state = '') {
    $('pageStatus').textContent = text;
    $('pageStatus').dataset.state = state;
  }

  function setError(message = '') {
    const el = $('errorMessage');
    el.textContent = message;
    el.hidden = !message;
    if (message) el.scrollIntoView?.({ block: 'nearest' });
  }

  function render() {
    if (!snapshot) return;
    for (const input of siteInputs) {
      const field = input.dataset.siteField;
      if (!busy) input.checked = snapshot.effective[field];
      document.querySelector(`[data-source="${field}"]`).textContent =
        t(snapshot.overrides[field] === null ? 'sourceGlobal' : 'sourceWebsite');
    }
    for (const input of globalInputs) {
      if (!busy) input.checked = snapshot.defaults[input.dataset.globalField];
    }
    const disabled = busy || !pageAvailable || paused;
    $('siteControls').disabled = disabled;
    $('genericControls').disabled = disabled;
    $('undoPick').hidden = !snapshot.picks.length;
    $('globalControls').disabled = busy;
    $('quickHide').disabled = disabled;
    $('pickLogo').disabled = disabled;
    $('pause').disabled = busy || !pageAvailable;
    $('resetSite').disabled = disabled || Object.values(snapshot.overrides).every(value => value === null);
  }

  function renderPicks(status) {
    const { picks } = snapshot;
    const states = new Map(status?.picks?.map((selector, index) => [selector, status.pickStates[index]]));
    const count = picks.filter(selector => states.get(selector) === 'hidden').length;
    $('pickStatus').hidden = !pageAvailable || paused || !picks.length;
    $('pickStatus').textContent = t('pickCount', [String(count), String(picks.length)]);
    $('manage').hidden = !picks.length;
    $('manageTitle').textContent = t('managePicks', String(picks.length));
    $('pickList').replaceChildren();
    if ($('pickList').hidden) return;
    for (const [index, selector] of picks.entries()) {
      const state = states.get(selector);
      const row = document.createElement('div');
      row.className = 'pick-row';
      const label = document.createElement('span');
      const labels = { hidden: 'matchHidden', visible: 'matchVisible', multiple: 'matchMultiple', unmatched: 'matchNone' };
      label.textContent = t('pickEntry', [String(picks.length - index), t(paused ? 'paused' : labels[state] || 'matchUnknown')]);
      row.append(label);
      const action = (key, callback) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'text-button';
        button.textContent = t(key);
        button.setAttribute('aria-label', t(key) + ' · ' + label.textContent);
        button.addEventListener('click', callback);
        row.append(button);
      };
      if (state && state !== 'unmatched') action('locatePick', () => command('LOCATE', { selector }));
      action('repick', () => command('PICK', { previous: selector }));
      action('deletePick', () => save(() => store.removePick(hostname, selector)));
      $('pickList').append(row);
    }
  }

  function showStatus(status) {
    const { effective, picks } = snapshot;
    const applied = status?.applied || {};
    const noRules = !site && !effective.genericRules && !picks.length;
    const showPicker = pageAvailable && !paused && !site && !applied.hideLogo;
    const pick = $('pickLogo');
    pick.className = showPicker ? 'primary' : 'text-button';
    if (showPicker) $('quickHide').before(pick);
    else $('undoPick').before(pick);
    $('quickHide').classList.toggle('secondary', showPicker);
    $('quickHide').hidden = paused;
    $('pause').hidden = !pageAvailable || !(paused || picks.length || effective.hideLogo || effective.hideTitle || effective.hideTabIcon);
    $('pause').textContent = t(paused ? 'resume' : 'pause');
    $('capacity').hidden = snapshot.itemCount < 460;
    $('capacity').textContent = t('capacity', String(snapshot.itemCount));
    if (!hostname) return setStatus(t('openWebsite'));
    if (!pageAvailable) return setStatus(t('pageUnavailable'), 'unavailable');
    if (paused) return setStatus(t('pausedNote'));
    const notes = [];
    if (effective.hideLogo && noRules) notes.push(t('noLogoRules'));
    else if ((effective.hideLogo || picks.length) && !applied.hideLogo) notes.push(t('noMatch'));
    if (status.iconBlocked) notes.push(t('iconBlocked'));
    if (notes.length) {
      const done = [];
      if (applied.hideLogo) done.push(t('pageBranding'));
      if (applied.hideTabIcon) done.push(t('tabIcon'));
      if (applied.hideTitle) done.push(t('tabTitle'));
      const note = notes.join(' ');
      return setStatus(done.length ? t('partialLogoStatus', [done.join(' + '), note]) : note, 'unavailable');
    }
    const count = Object.values(applied).filter(Boolean).length;
    setStatus(count ? t(count === 1 ? 'appliedOne' : 'appliedMany', String(count)) : t('nothingHidden'), count ? 'applied' : '');
  }

  async function checkTabIcon(status) {
    if (!status?.expectedIcon || !status.applied.hideTabIcon) return;
    // The document can accept a data URL even if Chromium refuses to use it for the tab.
    for (const delay of [0, 120, 240]) {
      if (delay) await new Promise(resolve => setTimeout(resolve, delay));
      const current = await chrome.tabs.get(tab.id);
      if (!current.url || current.favIconUrl === status.expectedIcon) return;
    }
    status.applied.hideTabIcon = false;
    status.iconBlocked = true;
  }

  let pageStatus;
  async function reload() {
    const current = ++viewRevision;
    const next = await store.read(hostname);
    let status = null;
    if (hostname) {
      try {
        const rules = await pageRules(next.effective);
        status = await chrome.tabs.sendMessage(tab.id, { type: 'HIDE_LOGOS_GET_STATUS', rules });
        await checkTabIcon(status);
      } catch { /* Existing tabs after extension installation may need a refresh. */ }
    }
    if (current !== viewRevision) return;
    snapshot = next;
    pageAvailable = !!(status?.ready && !status.error && status.hostname === hostname);
    paused = pageAvailable && !!status.paused;
    pageStatus = pageAvailable ? status : null;
    showStatus(pageStatus);
    renderPicks(pageStatus);
    render();
  }

  async function save(operation) {
    if (busy) return;
    busy = true;
    setError();
    render();
    let failure = '';
    try {
      await operation();
    } catch (error) {
      failure = t(storageError(error, 'saveError'));
    }
    try {
      await reload();
    } catch {
      if (!failure) failure = t('reloadError');
    } finally {
      busy = false;
      render();
      setError(failure);
    }
  }

  async function command(type, data = {}) {
    if (busy || !pageAvailable) return;
    busy = true;
    render();
    setError();
    try {
      const result = await chrome.tabs.sendMessage(tab.id, { type: 'HIDE_LOGOS_' + type, hostname, ...data });
      if (!result?.started) setError(t('pickUnavailable'));
      else if (type === 'PAUSE') await reload();
      else window.close();
    } catch {
      setError(t(type === 'PAUSE' ? 'reloadError' : 'pickUnavailable'));
    } finally {
      busy = false;
      render();
    }
  }

  for (const input of siteInputs) {
    input.addEventListener('change', () => {
      const value = input.checked;
      save(() => store.setSite(hostname, { [input.dataset.siteField]: value }));
    });
  }
  for (const input of globalInputs) {
    input.addEventListener('change', () => {
      const value = input.checked;
      save(() => store.setDefault(input.dataset.globalField, value));
    });
  }
  $('resetSite').addEventListener('click', () => save(() => store.resetSite(hostname)));
  $('quickHide').addEventListener('click', () => save(() => store.setSite(hostname, { hideLogo: true, hideTabIcon: true })));
  $('undoPick').addEventListener('click', () => {
    const selector = snapshot?.picks[0];
    if (selector) save(() => store.removePick(hostname, selector));
  });
  $('pickLogo').addEventListener('click', () => command('PICK'));
  $('pause').addEventListener('click', () => command('PAUSE', { paused: !paused }));
  $('manageTitle').addEventListener('click', () => {
    $('pickList').hidden = !$('pickList').hidden;
    $('manageTitle').setAttribute('aria-expanded', String(!$('pickList').hidden));
    renderPicks(pageStatus);
  });

  async function initialize() {
    [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    try {
      const url = new URL(tab?.url);
      if (url.protocol === 'http:' || url.protocol === 'https:') hostname = normalizeHostname(url.hostname);
    } catch { /* Browser pages and tabs without a URL have global controls only. */ }
    site = matchSite(hostname);
    $('currentSite').textContent = hostname || t('noWebsite');
    $('supportNote').textContent = hostname
      ? (site ? t('siteSupported', t(`site_${site.id}`)) : t('siteUnsupported'))
      : t('globalAvailable');
    if (hostname && !site) $('advanced').open = true;
    store.subscribe(() => {
      if (!busy) reload().catch(() => setError(t('reloadError')));
    }, hostname);
    await reload();
  }

  initialize().catch(() => {
    setError(t('loadError'));
    setStatus(t('settingsUnavailable'), 'unavailable');
  });
})();
