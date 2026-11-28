/* Signal Archive shared player. No dependencies, works from file:// and any static host.
   Usage in an album page:
     <script src="manifest.js"></script>            // defines window.ALBUM_MANIFEST
     <script src="../../shared/signal-player.js"></script>
     <div id="player"></div>
     <script>SignalPlayer.mount(document.getElementById('player'), window.ALBUM_MANIFEST)</script>
   Manifest shape (all paths relative to the album folder):
     { slug, artist, album, year, cover, description, credits,
       tracks:[{ n, title, src, download, duration, lyrics }] }
   The page owns all styling; the player only emits semantic markup with sp-* classes. */
(function (global) {
  'use strict';
  function fmt(s) {
    if (!isFinite(s) || s < 0) return '--:--';
    s = Math.floor(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag); if (cls) e.className = cls;
    if (text != null) e.textContent = text; return e;
  }
  function mount(root, m) {
    if (!root || !m || !Array.isArray(m.tracks)) {
      if (root) root.textContent = 'Album manifest missing or invalid.'; return null;
    }
    var audio = new Audio(); audio.preload = 'metadata';
    var cur = -1, continuous = true;
    root.classList.add('sp');

    var bar = el('div', 'sp-bar');
    var now = el('div', 'sp-now', 'Select a track');
    var prev = el('button', 'sp-btn sp-prev', '\u23EE'); prev.setAttribute('aria-label', 'Previous track');
    var play = el('button', 'sp-btn sp-play', '\u25B6'); play.setAttribute('aria-label', 'Play');
    var next = el('button', 'sp-btn sp-next', '\u23ED'); next.setAttribute('aria-label', 'Next track');
    var t0 = el('span', 'sp-time sp-elapsed', '0:00');
    var seek = el('input', 'sp-seek'); seek.type = 'range'; seek.min = 0; seek.max = 1000; seek.value = 0; seek.setAttribute('aria-label', 'Seek');
    var t1 = el('span', 'sp-time sp-total', '--:--');
    var vol = el('input', 'sp-vol'); vol.type = 'range'; vol.min = 0; vol.max = 1; vol.step = 0.01; vol.value = 1; vol.setAttribute('aria-label', 'Volume');
    var cont = el('label', 'sp-cont'); var cb = el('input'); cb.type = 'checkbox'; cb.checked = true;
    cont.appendChild(cb); cont.appendChild(document.createTextNode(' Play album through'));
    var msg = el('div', 'sp-msg'); msg.setAttribute('role', 'status');
    [now, prev, play, next, t0, seek, t1, vol, cont, msg].forEach(function (x) { bar.appendChild(x); });

    var list = el('ol', 'sp-list');
    var lyr = el('div', 'sp-lyrics');
    m.tracks.forEach(function (t, i) {
      var li = el('li', 'sp-track'); li.dataset.i = i;
      var b = el('button', 'sp-track-btn');
      b.appendChild(el('span', 'sp-n', String(t.n || i + 1).padStart(2, '0')));
      if (t.thumb) { var im = el('img', 'sp-thumb'); im.src = t.thumb; im.alt = ''; im.width = 44; im.height = 44; im.loading = 'lazy'; b.appendChild(im); }
      var tt = el('span', 'sp-title', t.title);
      if (t.note) tt.appendChild(el('small', 'sp-note', t.note));
      b.appendChild(tt);
      b.appendChild(el('span', 'sp-dur', t.duration ? fmt(t.duration) : ''));
      b.addEventListener('click', function () { load(i, true); });
      li.appendChild(b);
      if (t.download || t.src) {
        var a = el('a', 'sp-dl', 'Download'); a.href = t.download || t.src;
        a.setAttribute('download', ''); a.setAttribute('aria-label', 'Download ' + t.title);
        li.appendChild(a);
      }
      if (t.alternates && t.alternates.length) {
        t.alternates.forEach(function (alt, k) {
          var ab = el('button', 'sp-alt', alt.label || 'Alt take'); ab.title = 'Play alternate take: ' + (alt.label || '');
          ab.addEventListener('click', function () { load(i, true, k); });
          li.appendChild(ab);
        });
      }
      if (!t.src) { li.classList.add('sp-missing'); b.disabled = true; b.title = 'Audio not available'; }
      list.appendChild(li);
    });
    root.appendChild(bar); root.appendChild(list); root.appendChild(lyr);

    function mark() {
      Array.prototype.forEach.call(list.children, function (li, i) {
        li.classList.toggle('sp-current', i === cur);
        li.classList.toggle('sp-on-alt', i === cur && curAlt >= 0);
        if (i === cur) li.setAttribute('aria-current', 'true'); else li.removeAttribute('aria-current');
      });
    }
    function playable(i) { return m.tracks[i] && m.tracks[i].src; }
    var curAlt = -1;
    function load(i, autoplay, alt) {
      if (i < 0 || i >= m.tracks.length) return;
      if (!playable(i)) { msg.textContent = m.tracks[i].title + ': audio not available.'; return; }
      cur = i; var t = m.tracks[i]; msg.textContent = '';
      curAlt = (typeof alt === 'number' && t.alternates && t.alternates[alt]) ? alt : -1;
      var a = curAlt >= 0 ? t.alternates[curAlt] : null;
      audio.src = a ? a.src : t.src;
      now.textContent = String(t.n || i + 1).padStart(2, '0') + ' \u2014 ' + t.title + (a ? ' (' + (a.label || 'alt take') + ')' : '');
      lyr.textContent = t.lyrics || ''; lyr.hidden = !t.lyrics;
      mark(); root.dispatchEvent(new CustomEvent('sp:track', { detail: { index: i, track: t, alt: curAlt } }));
      if (autoplay) audio.play().catch(function () { msg.textContent = 'Press play to start (browser needs a tap first).'; });
    }
    function step(d) {
      for (var j = cur + d; j >= 0 && j < m.tracks.length; j += d) if (playable(j)) return load(j, true);
    }
    play.addEventListener('click', function () {
      if (cur < 0) { step(1); return; }
      if (audio.paused) audio.play().catch(function (e) { msg.textContent = 'Playback failed: ' + e.message; });
      else audio.pause();
    });
    prev.addEventListener('click', function () { if (audio.currentTime > 3) audio.currentTime = 0; else step(-1); });
    next.addEventListener('click', function () { step(1); });
    cb.addEventListener('change', function () { continuous = cb.checked; });
    vol.addEventListener('input', function () { audio.volume = +vol.value; });
    var seeking = false;
    seek.addEventListener('input', function () { seeking = true; t0.textContent = fmt(seek.value / 1000 * audio.duration); });
    seek.addEventListener('change', function () { if (isFinite(audio.duration)) audio.currentTime = seek.value / 1000 * audio.duration; seeking = false; });
    audio.addEventListener('timeupdate', function () {
      if (seeking || !isFinite(audio.duration)) return;
      seek.value = Math.round(audio.currentTime / audio.duration * 1000); t0.textContent = fmt(audio.currentTime);
    });
    audio.addEventListener('loadedmetadata', function () { t1.textContent = fmt(audio.duration); });
    audio.addEventListener('play', function () { play.textContent = '\u23F8'; play.setAttribute('aria-label', 'Pause'); root.classList.add('sp-playing'); });
    audio.addEventListener('pause', function () { play.textContent = '\u25B6'; play.setAttribute('aria-label', 'Play'); root.classList.remove('sp-playing'); });
    audio.addEventListener('ended', function () { if (continuous) step(1); });
    audio.addEventListener('error', function () {
      if (cur >= 0) { msg.textContent = m.tracks[cur].title + ': file could not be loaded (' + (audio.getAttribute('src') || m.tracks[cur].src) + ').'; list.children[cur].classList.add('sp-error'); }
    });
    document.addEventListener('keydown', function (e) {
      if (e.target && /INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName)) return;
      if (e.code === 'Space') { e.preventDefault(); play.click(); }
      else if (e.code === 'ArrowRight' && e.shiftKey) step(1);
      else if (e.code === 'ArrowLeft' && e.shiftKey) step(-1);
    });
    var api = { audio: audio, get alt() { return curAlt; }, load: load, next: function () { step(1); }, prev: function () { step(-1); }, get index() { return cur; } };
    root._signalPlayer = api; return api;
  }
  global.SignalPlayer = { mount: mount, fmt: fmt };
})(window);
