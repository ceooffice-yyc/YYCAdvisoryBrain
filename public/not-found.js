// The "Page not found" page (public/404.html): after 3 seconds it takes the person back to the first page, with a quiet countdown line and a "Stay here" button
// (people must be able to stop an automatic redirect). It is a separate file because the site's security policy does not allow inline scripts.
//   - open any unknown address with ?stay (e.g. /no-such-page?stay) to switch the redirect off: used by the automated tests and by anyone who wants to read the page;
//   - location.replace() is used, so the Back button does not return to this page and bounce the person forward again;
//   - without JavaScript, a <noscript> meta refresh in the page does the same after 3 seconds;
//   - the leaning "0" book is a small toy: pressing it nudges it and it says something. It does not stop the redirect.
(function () {
  var SECONDS = 3;
  var $ = function (id) { return document.getElementById(id); };
  var main = $('main'), count = $('count'), num = $('num'), say = $('say'), stay = $('stay'), go = $('go'), back = $('back');
  if (!main || !count || !num || !say || !stay || !go) { try { location.replace('/'); } catch { /* the link on the page still works */ } return; }

  var show = function (el, on) { if (on) el.removeAttribute('hidden'); else el.setAttribute('hidden', ''); };
  var stopped = false, left = SECONDS, timer = null;
  var words = function (n) { return 'Walking you back to the first page in ' + n + ' second' + (n === 1 ? '' : 's') + '…'; };

  // the visible text (#num) changes every second; screen readers hear one sentence only (#say), so they are not interrupted each second
  function stop(message) {
    stopped = true;
    if (timer) clearInterval(timer);
    show(stay, false);
    num.textContent = message; say.textContent = message; show(count, true);
  }

  // "Go back" only makes sense when there is somewhere to go back to
  if (back) {
    if (history.length > 1) { show(back, true); back.addEventListener('click', function () { stopped = true; if (timer) clearInterval(timer); history.back(); }); }
  }

  // the "0" book: press it and it jolts, says something, and every fourth time falls over and gets back up
  var zero = $('zero'), bubble = $('bubble');
  if (zero && bubble) {
    var lines = ['Oof!', 'Still not here.', 'Try the front desk.', 'Timber!', 'Not me. I am a 0.'];
    var presses = 0, hide = null;
    zero.addEventListener('click', function () {
      var fall = presses % 4 === 3;
      bubble.textContent = fall ? lines[3] : lines[presses % 3];
      zero.classList.remove('bump', 'flop'); bubble.classList.remove('on');
      void zero.offsetWidth; // restart the animations
      zero.classList.add(fall ? 'flop' : 'bump'); bubble.classList.add('on');
      presses += 1;
      clearTimeout(hide); hide = setTimeout(function () { zero.classList.remove('bump', 'flop'); bubble.classList.remove('on'); }, 1800);
    });
  }

  if (/(^|[?&])stay(=|&|$)/.test(location.search)) { stop('Automatic redirect is off.'); return; }

  num.textContent = words(left); say.textContent = words(left);
  show(count, true); show(stay, true);

  timer = setInterval(function () {
    if (stopped) return;
    left -= 1;
    if (left <= 0) {
      clearInterval(timer);
      try { location.replace('/'); } catch { window.location.href = "/"; }
      return;
    }
    num.textContent = words(left);
  }, 1000);

  stay.addEventListener('click', function () { stop('Okay, we will wait here. Stay as long as you like.'); go.focus(); });
  go.addEventListener('click', function () { stopped = true; if (timer) clearInterval(timer); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !stopped) stop('Okay, we will wait here. Stay as long as you like.'); });
})();
