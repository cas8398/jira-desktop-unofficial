(() => {
  const target = new URL(location.hash.slice(1));
  if (!['https:', 'http:'].includes(target.protocol)) return;
  document.querySelector('p').textContent = target.host;
  document.title = 'Opening ' + target.host + '…';
  // Let the splash paint before WebKit starts replacing the document.
  setTimeout(() => location.replace(target.href), 100);
})();
