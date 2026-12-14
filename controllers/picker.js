(() => {
  'use strict';

  const t = key => chrome.i18n.getMessage(key);
  const region = 'header, nav, [role="banner"]';
  const excluded = 'html, body, main, header, footer, nav, aside, form, iframe, input, textarea, select, [role="main"], [role="dialog"], [contenteditable="true"]';

  function safeTarget(element) {
    if (!element || element.shadowRoot || element.matches(excluded) ||
        element.querySelector('main, header, footer, nav, form, input, textarea, select, iframe, [role="main"]')) return false;
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 &&
      rect.width * rect.height < innerWidth * innerHeight * 0.45;
  }

  // Prefer short structural identifiers. Avoid copying page text, paths and account labels into sync.
  function selectorFor(target) {
    const simple = value => value && /^[a-zA-Z_-][\w-]{0,63}$/.test(value) && !/\d{6}|[a-f0-9]{16}/i.test(value);
    const unique = selector => {
      const hits = document.querySelectorAll(selector);
      return hits.length === 1 && hits[0] === target;
    };
    const container = target.closest(region);
    const scope = container ? (container.matches('header, nav') ? container.localName : '[role="banner"]') + ' ' : '';
    let tail = '';
    for (let node = target; node && node !== document.body; node = node.parentElement) {
      const tag = CSS.escape(node.localName);
      if (simple(node.id)) {
        const id = '#' + CSS.escape(node.id) + tail;
        if (unique(id)) return id;
      }
      const testId = node.getAttribute('data-testid');
      const brand = [...node.classList].find(name => simple(name) && /logo|brand|wordmark/i.test(name));
      const anchors = [];
      if (simple(testId)) anchors.push(tag + '[data-testid="' + CSS.escape(testId) + '"]');
      if (brand) anchors.push(tag + '.' + CSS.escape(brand));
      if (node.matches('a[href="/"]') && scope) anchors.push('a[href="/"]');
      if (node.matches('img[alt~="logo" i]')) anchors.push('img[alt~="logo" i]');
      if (node === container) anchors.push(scope.trim());
      for (const anchor of anchors) {
        const selector = (node === container ? '' : scope) + anchor + tail;
        if (unique(selector)) return selector;
      }
      // Refuse an ambiguous sibling position instead of saving an index that can switch targets.
      const part = anchors[0] || tag + ':only-of-type';
      if (!node.matches(part) || node === container) break;
      tail = ' > ' + part + tail;
      if (tail.length > 600) break;
    }
    const path = 'body' + tail;
    return tail && unique(path) ? path : null;
  }

  function matches(selector) {
    try { return document.querySelectorAll(selector); }
    catch { return []; }
  }

  class LogoPicker {
    constructor(save) {
      this.save = save;
      this.sheet = null;
      this.selectors = [];
      this.cancel = null;
      this.dismiss = null;
    }

    apply(selectors, checkMatches = false) {
      // A rule that was unique on another page must not hide a second, unrelated link.
      if (checkMatches || selectors !== this.input) {
        this.input = selectors;
        this.unique = selectors.filter(selector => matches(selector).length <= 1);
      }
      selectors = this.unique;
      const same = selectors.length === this.selectors.length && selectors.every((s, i) => s === this.selectors[i]);
      if (same && (!selectors.length || document.adoptedStyleSheets.includes(this.sheet))) return;
      const sheets = document.adoptedStyleSheets.filter(sheet => sheet !== this.sheet);
      if (!same) {
        this.sheet = selectors.length ? new CSSStyleSheet() : null;
        for (const selector of selectors) {
          const index = this.sheet.insertRule(':not(*) { opacity: 0 !important }');
          // A saved selector can start matching a page shell after a redesign.
          this.sheet.cssRules[index].selectorText = selector + ':not(:has(main, header, nav, footer, form, [role="main"]))';
        }
        this.selectors = selectors;
      }
      if (this.sheet) sheets.push(this.sheet);
      document.adoptedStyleSheets = sheets;
    }

    inspect(selectors) {
      return selectors.map(selector => {
        const nodes = matches(selector);
        if (!nodes.length) return 'unmatched';
        if (nodes.length > 1) return 'multiple';
        return getComputedStyle(nodes[0]).opacity === '0' ? 'hidden' : 'visible';
      });
    }

    notice(message, undo, target) {
      this.dismiss?.();
      const notice = document.createElement('div');
      notice.setAttribute('data-hide-logos-notice', '');
      const text = document.createElement('span');
      text.setAttribute('role', 'status');
      text.textContent = t(message);
      notice.append(text);
      let marker;
      const dismiss = () => {
        marker?.remove();
        clearTimeout(timer);
        notice.remove();
        window.removeEventListener('pagehide', dismiss);
        if (this.dismiss === dismiss) this.dismiss = null;
      };
      this.dismiss = dismiss;
      let timer = setTimeout(dismiss, undo ? 6500 : 3000);
      window.addEventListener('pagehide', dismiss);
      if (undo) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = t('undoNow');
        button.addEventListener('click', async event => {
          if (!event.isTrusted || button.disabled) return;
          clearTimeout(timer);
          button.disabled = true;
          try {
            await undo();
            dismiss();
          } catch {
            text.textContent = t('undoError');
            button.disabled = false;
            timer = setTimeout(dismiss, 6500);
          }
        });
        notice.append(button);
      }
      document.documentElement.append(notice);
      if (target) {
        target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
        const box = target.getBoundingClientRect();
        marker = document.createElement('div');
        marker.setAttribute('data-hide-logos-location', '');
        Object.assign(marker.style, {
          top: box.top + 'px', left: box.left + 'px', width: box.width + 'px', height: box.height + 'px'
        });
        document.documentElement.append(marker);
      }
    }

    locate(selector) {
      const target = matches(selector)[0];
      if (!target) return false;
      this.notice('located', null, target);
      return true;
    }

    start(previous) {
      this.cancel?.();
      this.dismiss?.();
      const overlay = document.createElement('div');
      overlay.setAttribute('data-hide-logos-picker', '');
      overlay.tabIndex = -1;
      const frame = document.createElement('div');
      frame.className = 'pick-frame';
      frame.hidden = true;
      const bar = document.createElement('div');
      bar.className = 'pick-bar';
      const hint = document.createElement('span');
      hint.setAttribute('role', 'status');
      hint.textContent = t(previous ? 'repickHint' : 'pickHint');
      const cancelButton = document.createElement('button');
      cancelButton.type = 'button';
      cancelButton.textContent = t('pickCancel');
      bar.append(hint, cancelButton);
      overlay.append(frame, bar);
      const previousFocus = document.activeElement;
      document.documentElement.append(overlay);
      overlay.focus({ preventScroll: true });

      const listeners = new AbortController();
      const { signal } = listeners;
      let saving = false;
      let preview = null;
      const cancel = () => {
        listeners.abort();
        overlay.remove();
        this.cancel = null;
        if (previousFocus?.isConnected) previousFocus.focus?.({ preventScroll: true });
      };
      this.cancel = cancel;
      window.addEventListener('pagehide', cancel, { signal });
      window.addEventListener('keydown', event => {
        if (event.key === 'Escape' || event.key === 'Tab') {
          event.preventDefault();
          event.stopImmediatePropagation();
          if (saving) return;
          if (event.key === 'Escape') cancel();
          else cancelButton.focus({ preventScroll: true });
        }
      }, { capture: true, signal });
      cancelButton.addEventListener('click', event => {
        event.stopPropagation();
        if (!saving) cancel();
      });

      function targetAt(event) {
        const hit = document.elementsFromPoint(event.clientX, event.clientY)
          .find(element => !overlay.contains(element));
        const target = hit?.closest('svg') || hit;
        return safeTarget(target) ? target : null;
      }

      function show(target) {
        preview = target;
        frame.hidden = !target;
        if (!target) return;
        const box = target.getBoundingClientRect();
        Object.assign(frame.style, {
          top: box.top + 'px', left: box.left + 'px', width: box.width + 'px', height: box.height + 'px'
        });
      }
      window.addEventListener('scroll', () => show(null), { capture: true, signal });
      window.addEventListener('resize', () => show(null), { signal });
      overlay.addEventListener('pointermove', event => show(bar.contains(event.target) ? null : targetAt(event)));
      overlay.addEventListener('click', async event => {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.isTrusted || saving || bar.contains(event.target)) return;
        const target = targetAt(event);
        if (target !== preview) {
          show(target);
          hint.textContent = t('pickDifferent');
          return;
        }
        const selector = target && selectorFor(target);
        if (!selector) {
          hint.textContent = t('pickDifferent');
          return;
        }
        saving = true;
        cancelButton.disabled = true;
        try {
          const undo = await this.save(selector, previous);
          if (this.cancel !== cancel) return;
          cancel();
          this.notice(getComputedStyle(target).opacity === '0' ? 'picked' : 'pickVisible', undo);
        } catch (error) {
          const key = error.message === 'duplicate' ? 'pickDuplicate' : error.message === 'missing' ? 'pickMissing' :
            globalThis.HideLogos.storageError(error, 'pickRetry');
          hint.textContent = t(key === 'storageFull' ? 'pickSaveError' : key);
        } finally {
          saving = false;
          cancelButton.disabled = false;
        }
      });
    }
  }

  globalThis.HideLogos = { ...globalThis.HideLogos, LogoPicker };
})();
