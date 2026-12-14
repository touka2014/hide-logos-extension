(() => {
  'use strict';
  const { fields, siteKey, storageError } = globalThis.HideLogos;
  const $ = id => document.getElementById(id);
  const t = (key, values) => chrome.i18n.getMessage(key, values);
  const sync = chrome.storage.sync;
  const format = 'hide-logos/1';
  const defaults = ['hideLogos', 'maskTab', 'maskTitle', 'genericLogos'];
  const prefix = 'hideLogos.v3.site.';
  let pending = null;

  document.documentElement.lang = t('languageCode');
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);

  function error(message = '') {
    $('errorMessage').textContent = message;
    $('errorMessage').hidden = !message;
  }

  function valid(key, value) {
    if (defaults.includes(key)) return typeof value === 'boolean';
    if (!key.startsWith(prefix)) return false;
    const parts = key.slice(prefix.length).match(/^([a-z0-9._%\-]+?)\.(hideLogo|hideTabIcon|hideTitle|genericRules|pick:(.+))$/i);
    if (!parts) return false;
    const [, encoded, field, selector] = parts;
    const host = decodeURIComponent(encoded);
    if (new URL('https://' + host).hostname !== host || siteKey(host, field) !== key) return false;
    if (!selector) return fields.includes(field) && (value === null || typeof value === 'boolean');
    const syntax = selector.replace(/\\./g, '_');
    if (!Number.isSafeInteger(value) || value < 0 || selector.length > 1500 ||
        /[{},;*]|:(?!only-of-type|nth-of-type\(\d+\))/.test(syntax)) return false;
    if (/^(?:html|body|main|form|header|nav|footer|aside)$/i.test(selector)) return false;
    document.querySelector(selector);
    return true;
  }

  // Flatten legacy overrides, preserving per-field v3 precedence without copying unrelated keys.
  function collect(raw) {
    const result = {};
    for (const [host, values] of Object.entries(raw.siteSettings || {})) {
      for (const field of fields) {
        if (typeof values?.[field] === 'boolean') result[siteKey(host, field)] = values[field];
      }
    }
    for (const [key, value] of Object.entries(raw)) {
      if (defaults.includes(key) || key.startsWith(prefix)) {
        if (value === null) delete result[key];
        else result[key] = value;
      }
    }
    return result;
  }

  async function usage() {
    const raw = await sync.get(null);
    const bytes = await sync.getBytesInUse(null);
    $('usage').textContent = t('usage', [String(Object.keys(raw).length), (bytes / 1024).toFixed(1)]);
  }

  $('export').addEventListener('click', async () => {
    error();
    try {
      const settings = collect(await sync.get(null));
      const file = new Blob([JSON.stringify({ format, settings }, null, 2)], { type: 'application/json' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = 'hide-logos-settings.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    } catch { error(t('loadError')); }
  });

  async function additions(settings) {
    const raw = await sync.get(null);
    const current = { ...collect(raw), ...raw };
    return Object.fromEntries(Object.entries(settings).filter(([key]) => !Object.hasOwn(current, key)));
  }

  $('choose').addEventListener('click', () => $('file').click());
  $('file').addEventListener('change', async () => {
    const file = $('file').files[0];
    if (!file) return;
    $('file').value = '';
    pending = null;
    $('preview').textContent = '';
    $('import').hidden = true;
    $('choose').disabled = true;
    error();
    try {
      if (file.size > 512 * 1024) throw new Error();
      const data = JSON.parse(await file.text());
      if (data?.format !== format || !data.settings || Object.getPrototypeOf(data.settings) !== Object.prototype) throw new Error();
      const entries = Object.entries(data.settings);
      if (entries.length > 2048 || !entries.every(([key, value]) => valid(key, value))) throw new Error();
      const keys = Object.keys(await additions(data.settings));
      pending = Object.fromEntries(keys.map(key => [key, data.settings[key]]));
      $('preview').textContent = t('previewImport', [String(keys.length), String(entries.length - keys.length)]);
      $('import').hidden = !keys.length;
    } catch { error(t('invalidFile')); }
    finally { $('choose').disabled = false; }
  });

  $('import').addEventListener('click', async () => {
    if (!pending) return;
    error();
    $('import').disabled = $('choose').disabled = true;
    try {
      const values = await additions(pending);
      if (Object.keys(values).length) await sync.set(values);
      pending = null;
      $('import').hidden = true;
      $('preview').textContent = t('imported', String(Object.keys(values).length));
      usage().catch(() => error(t('reloadError')));
    } catch (cause) { error(t(storageError(cause, 'saveError'))); }
    finally { $('import').disabled = $('choose').disabled = false; }
  });

  usage().catch(() => error(t('loadError')));
})();
