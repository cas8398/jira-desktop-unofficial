function installFindFallback(webView2) {
  if (window !== window.top) return;

  let bar, input, status, previousFocus, pending;
  let current = null;
  const engineFind = typeof window.find === 'function' && window.find.bind(window);

  function clear() {
    current = null;
    status.textContent = '';
    window.getSelection().removeAllRanges();
  }

  function close() {
    clear();
    bar.remove();
    if (previousFocus && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    previousFocus = null;
  }

  // Last resort for webviews without window.find. Keep the page DOM intact.
  function selectText(query, backwards) {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    const ranges = [];
    let index = -1;
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.parentElement || node.parentElement.closest('script,style,textarea,select,[inert]')) continue;
      pattern.lastIndex = 0;
      let match;
      while ((match = pattern.exec(node.data))) {
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, pattern.lastIndex);
        if (!range.getClientRects().length || getComputedStyle(node.parentElement).visibility !== 'visible') continue;
        if (current && current.startContainer === node && current.startOffset === match.index) {
          index = ranges.length;
        }
        ranges.push(range);
      }
    }
    if (!ranges.length) return false;
    if (index < 0 && backwards) index = 0;
    current = ranges[(index + (backwards ? -1 : 1) + ranges.length) % ranges.length];
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(current);
    current.startContainer.parentElement.scrollIntoView({ block: 'center', inline: 'nearest' });
    return true;
  }

  function search(backwards, restart) {
    const query = input.value;
    if (restart || !query) clear();
    if (!query) return;
    let found;
    if (engineFind) {
      try {
        found = engineFind(query, false, backwards, true);
      } catch (_) {
        // Some embedded engines expose the method but reject calls.
      }
    }
    if (typeof found !== 'boolean') found = selectText(query, backwards);
    status.textContent = found ? '' : 'No matches';
    if (bar.shadowRoot.activeElement !== input) input.focus({ preventScroll: true });
  }

  function createBar() {
    bar = document.createElement('jdu-find');
    const root = bar.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = `
      :host { all: initial; position: fixed; top: 10px; right: 10px;
        z-index: 2147483647; display: flex; align-items: center; gap: 5px;
        font: 14px system-ui; color-scheme: light dark; color: CanvasText;
        background: Canvas; border: 1px solid #8888; border-radius: 8px;
        padding: 6px; box-shadow: 0 4px 18px #0003; max-width: calc(100vw - 36px) }
      input { width: 200px; min-width: 0; padding: 5px; font: inherit }
      button { cursor: pointer; font-size: 17px; min-width: 30px }
      output { white-space: nowrap; font-size: 12px }`;
    input = document.createElement('input');
    input.placeholder = 'Find in page';
    input.setAttribute('aria-label', input.placeholder);
    input.spellcheck = false;
    input.oninput = () => search(false, true);
    status = document.createElement('output');
    root.append(style, input, status);
    for (const [icon, title, handler] of [
      ['↑', 'Previous (Shift+Enter)', () => search(true)],
      ['↓', 'Next (Enter)', () => search(false)],
      ['×', 'Close (Esc)', close]
    ]) {
      const button = document.createElement('button');
      button.textContent = icon;
      button.title = title;
      button.onmousedown = event => event.preventDefault();
      button.onclick = handler;
      root.append(button);
    }
    root.addEventListener('keydown', event => event.stopPropagation());
  }

  function open(query) {
    if (!document.body) return;
    if (!bar) createBar();
    if (!bar.isConnected || typeof query === "string") {
      if (!bar.isConnected) previousFocus = document.activeElement;
      input.value = typeof query === 'string' ? query : window.getSelection().toString().trim();
      status.textContent = '';
      const dialog = document.querySelector('dialog[open]');
      (dialog || document.body).append(bar);
      if (input.value) search(false, true);
    }
    input.focus();
    input.select();
  }

  function cancelPending() {
    clearTimeout(pending);
    pending = null;
  }
  window.addEventListener('jdu-native-find', () => {
    if (bar && bar.isConnected) {
      previousFocus = null;
      close();
    }
  });
  window.addEventListener('jdu-find-fallback', event => {
    cancelPending();
    if (typeof event.detail === 'string') open(event.detail);
  });
  window.addEventListener('blur', cancelPending);
  window.addEventListener('pagehide', cancelPending);
  window.addEventListener('keydown', event => {
    if (event.isComposing || event.altKey) return;
    const key = event.key.toLowerCase();
    const shortcut = event.ctrlKey || event.metaKey;
    const visible = bar && bar.isConnected;
    if (shortcut && key === 'f') {
      cancelPending();
      if (webView2 && !event.shiftKey && !visible) {
        // Preserve the default action. A native bar normally takes focus.
        pending = setTimeout(() => {
          if (document.hasFocus()) open();
        }, 400);
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      open();
    } else if (visible && (key === 'escape' || (shortcut && key === 'g') ||
               (key === 'enter' && bar.shadowRoot.activeElement === input))) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (key === 'escape') close();
      else search(event.shiftKey);
    }
  }, true);
}
