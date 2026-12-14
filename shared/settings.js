(() => {
  'use strict';

  const { normalizeHostname } = globalThis.HideLogos;
  const fields = ['hideLogo', 'hideTabIcon', 'hideTitle', 'genericRules'];
  const globalKeys = {
    hideLogo: 'hideLogos',
    hideTabIcon: 'maskTab',
    hideTitle: 'maskTitle',
    genericRules: 'genericLogos'
  };
  const prefix = 'hideLogos.v3.site.';

  function siteKey(hostname, field) {
    return `${prefix}${encodeURIComponent(normalizeHostname(hostname))}.${field}`;
  }

  function resolveSettings(raw, hostname) {
    const host = normalizeHostname(hostname);
    const legacy = raw.siteSettings && Object.hasOwn(raw.siteSettings, host)
      ? raw.siteSettings[host] : null;
    const defaults = {};
    const overrides = {};
    const effective = {};
    for (const field of fields) {
      defaults[field] = raw[globalKeys[field]] === true;
      const key = siteKey(host, field);
      // A null v3 value explicitly means "inherit" and masks any old override.
      const value = Object.hasOwn(raw, key) ? raw[key] : legacy?.[field];
      overrides[field] = typeof value === 'boolean' ? value : null;
      effective[field] = overrides[field] ?? defaults[field];
    }
    const pickPrefix = siteKey(host, 'pick:');
    const picks = Object.keys(raw)
      .filter(key => key.startsWith(pickPrefix) && Number.isFinite(raw[key]))
      .sort((a, b) => raw[b] - raw[a] || a.localeCompare(b))
      .map(key => key.slice(pickPrefix.length));
    return { defaults, overrides, effective, picks, itemCount: Object.keys(raw).length };
  }

  function storageError(error, fallback) {
    const reason = String(error?.message || '');
    if (/maxwrite|write_operations|write operations/i.test(reason)) return 'writeLimit';
    if (/maxitems|quota_bytes|quotabytes|MAX_ITEMS/i.test(reason)) return 'storageFull';
    return fallback;
  }

  function createSettingsStore(storage) {
    function validateField(field) {
      if (!fields.includes(field)) throw new Error('Unknown setting');
    }

    return {
      async read(hostname) {
        return resolveSettings(await storage.sync.get(null), hostname);
      },
      async setSite(hostname, changes) {
        if (!hostname) throw new Error('A website is required');
        const values = {};
        for (const [field, value] of Object.entries(changes)) {
          validateField(field);
          if (value !== null && typeof value !== 'boolean') throw new Error('Invalid setting');
          values[siteKey(hostname, field)] = value;
        }
        // Separate keys prevent concurrent tabs from overwriting unrelated options/sites.
        await storage.sync.set(values);
      },
      async setDefault(field, value) {
        validateField(field);
        if (typeof value !== 'boolean') throw new Error('Invalid setting');
        await storage.sync.set({ [globalKeys[field]]: value });
      },
      async addPick(hostname, selector, previous = null) {
        if (!hostname || !selector) throw new Error('A website and logo are required');
        const key = siteKey(hostname, 'pick:') + selector;
        const oldKey = previous && siteKey(hostname, 'pick:') + previous;
        const raw = await storage.sync.get(null);
        if (Object.hasOwn(raw, key)) return null;
        if (oldKey && !Object.hasOwn(raw, oldKey)) throw new Error('missing');
        const stamp = Date.now();
        await storage.sync.set({ [key]: stamp });
        if (oldKey) {
          // Never drop the original if saving the replacement failed.
          try {
            await storage.sync.remove(oldKey);
          } catch (error) {
            await storage.sync.remove(key);
            throw error;
          }
        }
        return async () => {
          const current = await storage.sync.get(null);
          if (current[key] !== stamp) return;
          if (oldKey && !Object.hasOwn(current, oldKey)) await storage.sync.set({ [oldKey]: raw[oldKey] });
          await storage.sync.remove(key);
        };
      },
      async removePick(hostname, selector) {
        await storage.sync.remove(siteKey(hostname, 'pick:') + selector);
      },
      async resetSite(hostname) {
        if (!hostname) throw new Error('A website is required');
        const raw = await storage.sync.get(null);
        const legacy = raw.siteSettings?.[normalizeHostname(hostname)];
        const inherit = {};
        const remove = [];
        for (const field of fields) {
          const key = siteKey(hostname, field);
          if (typeof legacy?.[field] === 'boolean') inherit[key] = null;
          else if (Object.hasOwn(raw, key)) remove.push(key);
        }
        // Keep tombstones only for settings that would otherwise reappear.
        await Promise.all(remove.map(key => storage.sync.remove(key)));
        if (Object.keys(inherit).length) await storage.sync.set(inherit);
      },
      subscribe(listener, hostname) {
        const onChange = (changes, area) => {
          if (area === 'sync' && Object.keys(changes).some(key =>
            key === 'siteSettings' || Object.values(globalKeys).includes(key) ||
            (hostname == null ? key.startsWith(prefix) : fields.some(field => key === siteKey(hostname, field)) ||
              key.startsWith(siteKey(hostname, 'pick:')))
          )) listener();
        };
        storage.onChanged.addListener(onChange);
        return () => storage.onChanged.removeListener(onChange);
      }
    };
  }

  globalThis.HideLogos = { ...globalThis.HideLogos, fields, siteKey, resolveSettings, createSettingsStore, storageError };
})();
