(() => {
  'use strict';

  const { normalizeHostname, matchSite, createSettingsStore, FaviconController, TitleController, LogoPicker } = globalThis.HideLogos;
  const hostname = normalizeHostname(location.hostname);
  const site = matchSite(hostname);
  const store = createSettingsStore(chrome.storage);
  const favicon = new FaviconController(document);
  const title = new TitleController(document);
  const picker = new LogoPicker(async (selector, previous) => {
    const undo = await store.addPick(hostname, selector, previous);
    if (!undo) throw new Error('duplicate');
    await refresh();
    return undo;
  });
  const attributes = ['data-hide-logos-site', 'data-hide-logos', 'data-hide-logos-generic'];
  let settings = null;
  let picks = [];
  let error = null;
  let paused = false;
  let revision = 0;
  let latestRead = Promise.resolve();
  let observedRoot = null;

  const headObserver = new MutationObserver(applyHead);
  const structureObserver = new MutationObserver(apply);

  function applyHead(records = []) {
    title.recordChanges(records);
    title.recordChanges(headObserver.takeRecords());
    headObserver.disconnect();
    if (!paused && settings?.hideTabIcon) favicon.apply();
    else favicon.restore();
    if (!paused && settings?.hideTitle) title.apply();
    else title.restore();
    if (!paused && document.head && (settings?.hideTabIcon || settings?.hideTitle)) {
      headObserver.observe(document.head, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['href', 'rel', 'type', 'sizes']
      });
    }
  }

  function apply() {
    const root = document.documentElement;
    if (root !== observedRoot) {
      observedRoot = root;
      structureObserver.disconnect();
      structureObserver.observe(document, { childList: true });
      if (root) structureObserver.observe(root, { childList: true, attributes: true, attributeFilter: attributes });
    }
    if (root) {
      const values = [site?.id || 'unknown', String(!paused && settings?.hideLogo === true), String(!paused && settings?.genericRules === true)];
      attributes.forEach((name, index) => {
        if (root.getAttribute(name) !== values[index]) root.setAttribute(name, values[index]);
      });
      picker.apply(paused ? [] : picks);
    }
    applyHead();
  }

  function getStatus(rules) {
    // The popup supplies the selectors from the packaged CSS only when it needs a live check.
    const pickStates = picker.inspect(picks);
    const enabled = settings?.hideLogo && (site || settings.genericRules);
    const preset = enabled && (!rules || rules.some(selector =>
      [...document.querySelectorAll(selector)].some(node => getComputedStyle(node).opacity === '0')
    ));
    return {
      hostname,
      site: site?.id || null,
      ready: settings !== null && document.documentElement !== null,
      error,
      settings,
      paused,
      picks,
      pickStates,
      expectedIcon: settings?.hideTabIcon && !paused ? globalThis.HideLogos.transparentIcon : null,
      applied: {
        hideLogo: !paused && !!(preset || pickStates.includes('hidden')),
        hideTabIcon: !!(!paused && settings?.hideTabIcon && document.head),
        hideTitle: !!(!paused && settings?.hideTitle && document.head && document.title === title.replacement)
      }
    };
  }

  async function refresh() {
    const current = ++revision;
    latestRead = store.read(hostname).then(result => {
      if (current !== revision) return;
      settings = result.effective;
      picks = result.picks;
      error = null;
      apply();
    }).catch(() => {
      if (current === revision) error = 'read';
    });
    await latestRead;
    if (current !== revision) await latestRead;
  }

  structureObserver.observe(document, { childList: true });
  store.subscribe(refresh, hostname);
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === 'HIDE_LOGOS_GET_STATUS') {
      refresh().then(() => sendResponse(getStatus(message.rules)));
      return true;
    }
    const ready = message.hostname === hostname && !!document.body && !!settings && !error;
    if (message.type === 'HIDE_LOGOS_PAUSE') {
      if (ready) {
        paused = message.paused === true;
        picker.cancel?.();
        picker.dismiss?.();
        apply();
      }
      sendResponse({ started: ready });
    } else if (message.type === 'HIDE_LOGOS_PICK') {
      const started = ready && !paused && (!message.previous || picks.includes(message.previous));
      if (started) picker.start(message.previous);
      sendResponse({ started });
    } else if (message.type === 'HIDE_LOGOS_LOCATE') {
      sendResponse({ started: ready && picks.includes(message.selector) && picker.locate(message.selector) });
    }
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) {
      paused = false;
      refresh();
    } else if (picks.length) apply();
  });
  document.addEventListener('DOMContentLoaded', () => {
    if (!paused && picks.length) picker.apply(picks, true);
  }, { once: true });
  apply();
  refresh();
})();
