/* Applies a saved light or dark choice before the page is drawn, so a reload never flashes the wrong theme.
   A separate file (not inline) because the security policy allows scripts from this site only. Auto = nothing saved. Kept in step with src/lib/theme.js. */
(function () {
  try {
    var v = localStorage.getItem('yyc-theme');
    if (v !== 'light' && v !== 'dark') return;
    document.documentElement.setAttribute('data-theme', v);
    var m = document.createElement('meta');
    m.id = 'yyc-theme-color'; m.name = 'theme-color'; m.content = v === 'dark' ? '#0D1720' : '#EAF5FC';
    document.head.insertBefore(m, document.head.firstChild);
  } catch { /* storage blocked: stay on Auto */ }
})();
