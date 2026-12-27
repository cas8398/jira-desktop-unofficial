(() => {
  if (window.top !== window) return;

  const host = document.createElement('jdu-loading');
  const root = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = `
    :host { all: initial; position: fixed; inset: 0; overflow: hidden; pointer-events: none;
      z-index: 2147483646; color-scheme: light dark; font: 14px system-ui, sans-serif }
    .track { position: absolute; inset: 0 0 auto; height: 4px;
      background: #388bff30; opacity: 0; transition: opacity .18s .2s }
    .line { height: 100%; background: #0c66e4; transform-origin: left;
      transform: scaleX(1); transition: transform .2s ease-out; box-shadow: 0 0 6px #388bff99 }
    .line::after { content: ''; position: absolute; inset: 0 0 0 auto; width: 40px;
      background: linear-gradient(90deg, transparent, #85b8ff) }
    .active { opacity: 1; transition: none }
    .active .line { animation: progress 15s linear forwards }
    @keyframes progress {
      0% { transform: scaleX(.07) } 4% { transform: scaleX(.35) }
      16% { transform: scaleX(.63) } 45% { transform: scaleX(.83) }
      100% { transform: scaleX(.94) }
    }
    .notice { position: absolute; bottom: 16px; left: 16px; display: flex;
      align-items: center; gap: 10px; padding: 10px 14px; border-radius: 9px;
      background: #172b4d; color: white; box-shadow: 0 3px 16px #091e4244 }
    .notice::before { content: ''; width: 13px; height: 13px; border: 2px solid #ffffff55;
      border-top-color: white; border-radius: 50%; animation: spin .8s linear infinite }
    @keyframes spin { to { transform: rotate(360deg) } }
    button { pointer-events: auto; color: white; font: inherit; font-weight: 600;
      background: #0c66e4; padding: 5px 10px; border-radius: 5px; border: 0; cursor: pointer }
    button:hover { background: #0055cc }
    .notice { transform: translateY(150%); display: none }
    .active ~ .notice { display: flex; will-change: transform }
    .active ~ .normal { animation: showLoading 15s linear forwards }
    .active ~ .delayed { animation: delayed 15s linear forwards }
    @keyframes showLoading {
      0%, 19.99%, 100% { transform: translateY(150%) }
      20%, 99.99% { transform: translateY(0) }
    }
    @keyframes delayed {
      0%, 99.99% { transform: translateY(150%) }
      100% { transform: translateY(0) }
    }
    @media (prefers-reduced-motion: reduce) {
      .active .line, .notice::before { animation: none }
      .active .line { transform: scaleX(.7) }
    }`;
  const track = document.createElement('div');
  track.className = 'track';
  const line = document.createElement('div');
  line.className = 'line';
  track.append(line);
  // WebKit may suspend main-thread updates during a slow navigation.
  // Both notices are painted up front for the compositor to reveal.
  function createNotice(kind, text) {
    const notice = document.createElement('div');
    notice.className = 'notice ' + kind;
    notice.setAttribute('role', 'status');
    notice.textContent = text;
    return notice;
  }
  const normal = createNotice('normal', 'Loading Jira…');
  const delayed = createNotice('delayed', 'Taking longer than usual…');
  const retry = document.createElement('button');
  retry.textContent = 'Retry';
  retry.tabIndex = -1;
  retry.onclick = () => location.reload();
  delayed.append(retry);
  root.append(style, track, normal, delayed);

  let opening = false;
  let loaded = document.readyState === 'complete';
  let active = false;
  let started = 0;
  const pending = new Set();
  let settle, limit;
  let url = location.href;

  function finish() {
    active = false;
    clearTimeout(settle);
    clearTimeout(limit);
    pending.clear();
    track.classList.remove('active');
  }

  function idle() {
    if (!active || !loaded || opening || pending.size) return;
    clearTimeout(settle);
    settle = setTimeout(finish, 400);
  }

  function start() {
    clearTimeout(settle);
    if (!active) {
      active = true;
      started = performance.now();
      track.classList.add('active');
      // A hanging background request must not leave a permanent progress bar.
      limit = setTimeout(() => { if (loaded && !opening) finish(); }, 45000);
    }
    idle();
  }

  function mount() {
    if (!document.body) return;
    ready.disconnect();
    opening = document.body.hasAttribute('data-jdu-opening');
    document.body.append(host);
    start();
  }
  const ready = new MutationObserver(mount);
  ready.observe(document, { childList: true, subtree: true });
  mount();
  window.addEventListener('load', () => {
    loaded = true;
    idle();
  }, { once: true });
  window.addEventListener('pagehide', finish);
  window.addEventListener('pageshow', event => { if (event.persisted) finish(); });

  // A real navigation begins before a new document is available.
  document.addEventListener('click', event => {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest && event.target.closest('a[href]');
    if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
    if (/^https?:$/.test(link.protocol) && link.href !== location.href) start();
  }, true);

  function routeChanged() {
    if (url === location.href) return;
    url = location.href;
    pending.clear();
    start();
  }
  for (const key of ['pushState', 'replaceState']) {
    const original = history[key];
    history[key] = function (...args) {
      const result = original.apply(this, args);
      routeChanged();
      return result;
    };
  }
  window.addEventListener('popstate', routeChanged);
  window.addEventListener('hashchange', routeChanged);

  // Observe only the startup burst of a navigation. Never inspect payloads
  // or consume responses, and leave the original fetch promise intact.
  function watch() {
    if (!active || performance.now() - started > 1600) return;
    clearTimeout(settle);
    const done = () => { if (pending.delete(done)) idle(); };
    pending.add(done);
    return done;
  }
  const fetch = window.fetch;
  if (fetch) {
    window.fetch = function (...args) {
      const response = fetch.apply(this, args);
      const done = watch();
      if (done) response.then(done, done);
      return response;
    };
  }
  const send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (...args) {
    const done = watch();
    if (done) this.addEventListener('loadend', done, { once: true });
    try {
      return send.apply(this, args);
    } catch (error) {
      if (done) done();
      throw error;
    }
  };
})();
