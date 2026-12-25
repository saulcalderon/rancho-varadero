/* ============================================================================
   scroll-world — portable scroll-scrubbed camera-flight engine
   Adapted for Rancho Varadero (Astro) from .claude/skills/scroll-world/references/scrub-engine.js
   ----------------------------------------------------------------------------
   Same chain and behaviour as the reference engine (sections + connectors, pinned per-section copy, route rail,
   prefers-reduced-motion, URL-bar resizes ignored on touch), with these changes for this project:

   1. ES module (`export function mountScrollWorld`).
   2. Adopts server-rendered markup when present (scenes with their poster <img>,
      copy <article>s, route links, hint, track anchors), so the copy, the single h1
      and the first poster are in the static HTML (SEO, LCP, no-JS). Anything not
      rendered by the page is built exactly like the reference engine does.
   3. The stage lives in a `position: sticky` viewport inside the container instead of
      `position: fixed`, so normal page sections can follow the scroll world. Scroll
      math is relative to the container's top.
   4. Per-section `focus` (0–100): horizontal object-position of stills and clips.
      Matters when the 16:9 film is cropped (portrait phones). Connectors interpolate
      from the previous stop's focus to the next one across the leg, so the crop at a
      seam always matches the stop on the other side.
   5. Sections are stills: no Ken Burns zoom. The still IS the neighbouring clip's first/last frame and must line up
      pixel for pixel at the seam.
   6. Real crossfade at seams: later segments stack above earlier ones, so the incoming segment dissolves in over the
      `crossfade` band before its start (the reference engine always kept the current segment on top, which made seams
      hard cuts).
   7. Copy plateau: each stop's copy is fully visible for the middle half of the stop
      (the camera is resting there) instead of only peaking at the exact middle. The
      copy scrim fades with the copy, so legs play full bleed.
   8. `navigator.connection.saveData` behaves like prefers-reduced-motion: posters only.
   9. Clips are drawn by clip-player.js (WebCodecs onto a <canvas>, <video> as fallback) in two layers: a light
      version of every leg downloads first, so the whole walk responds within moments, and the full-quality one of
      each leg follows, nearest first, and fades in over it when it is complete.
  10. CSS ships as a static stylesheet (src/styles/scroll-world.css) in the `sw` cascade
      layer instead of being injected at runtime, so server-rendered markup is styled
      before JS. The page's utilities and unlayered theme tokens win over it. The
      html/body overflow rule was dropped (the page uses overflow-x: clip, which keeps
      sticky working).
  11. Never shows a blank: a leg's still stays underneath its clip, a clip appears only once it holds a real frame,
      and a segment that has nothing to show yet leaves the previous one on screen.
  12. One smoothed scroll position drives everything (frame, seams, copy), so a seam never dissolves between two
      different moments of the walk. The loop sleeps when nothing moves.
  13. Emits `sw:progress` ({ loaded, failed, total }) and toggles `.is-waiting` while the current leg has no frame.

   USAGE
     mountScrollWorld(container, {
       diveScroll: 0.9,   // viewport-heights of scroll per section (stop)
       connScroll: 1.4,   // ...per connector clip
       crossfade: 0.07,   // seam dissolve width (viewport-heights)
       nav: false, atmosphere: false, progress: false,
       hint: 'scroll',
       sections: [{ id, label, focus, scroll, accent, eyebrow, title, body, tags, cta }],
       // One entry per leg (sections.length - 1). `wide` is the 16:9 film; `tall` is the same film already cropped
       // along the leg's focus, for portrait screens. Each lists its layers from lightest to best.
       connectors: [{ wide: { av1: [url, url], hevc: [url, url], h264: [url, url] }, tall: { … } }, …],
       codecs: [{ name: 'av1', codec: 'av01…' }, { name: 'hevc', codec: 'hvc1…' }],   // in order of preference
       size: [2560, 1440],   // largest clip, used to ask the browser what it can decode
       codec: 'hevc',        // optional: force one of them
     });

   THEME (CSS custom properties)
     --sw-bg, --sw-ink, --sw-ink-soft, --sw-accent, --sw-font-display, --sw-font-body
   ========================================================================== */

import { CanvasClip, VideoClip, pickSource } from './clip-player.js';

export function mountScrollWorld(container, config) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const saveData = !!(navigator.connection && navigator.connection.saveData);
  const noVideo = reduce || saveData;
  const coarse = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  // Phones held upright use the `tall` crop. Must match the media query of the stills in ScrollWorld.astro. By width, not
  // by aspect ratio: on a phone the ratio changes every time the URL bar slides in or out.
  const tallMQ = window.matchMedia('(max-width: 600px) and (orientation: portrait)');
  const SECTIONS = config.sections || [];
  const CONNECTORS = config.connectors || [];
  const DIVE_W = config.diveScroll || 1.3;
  const CONN_W = config.connScroll || 0.9;
  const CROSSFADE = config.crossfade != null ? config.crossfade : 0.12;
  const N = SECTIONS.length;
  if (!N) return;

  injectCSS();
  container.classList.add('sw-root');

  // ---- build the interleaved segment chain: stop0, conn0, stop1, … stopN-1 ----
  const SEGMENTS = [];
  SECTIONS.forEach((s, i) => {
    const focus = s.focus != null ? s.focus : 50;
    const dive = { kind: 'dive', si: i, accent: s.accent, w: s.scroll || DIVE_W, fx0: focus, fx1: focus };
    SEGMENTS.push(dive);
    s._seg = dive;
    if (i < N - 1 && CONNECTORS[i]) {
      const next = SECTIONS[i + 1];
      SEGMENTS.push({ kind: 'conn', si: i, sources: CONNECTORS[i], accent: next.accent, w: CONN_W,
                      fx0: focus, fx1: next.focus != null ? next.focus : 50 });
    }
  });
  const NSEG = SEGMENTS.length;

  // ---- DOM (adopt server-rendered nodes when present) ----
  const find = (sel) => container.querySelector(sel);
  const viewport = find('.sw-viewport') || el('div', 'sw-viewport');
  const sky = find('.sw-sky') || el('div', 'sw-sky');
  let particles = null;
  if (config.atmosphere !== false && !sky.children.length) {
    sky.appendChild(el('div', 'sw-sky__grad'));
    sky.appendChild(el('div', 'sw-sky__glow'));
    particles = el('div', 'sw-particles'); sky.appendChild(particles);
  }

  let scrollbarFill = null;
  const extras = [];
  if (config.progress) {
    const scrollbar = el('div', 'sw-scrollbar');
    scrollbarFill = el('span'); scrollbar.appendChild(scrollbarFill);
    extras.push(scrollbar);
  }

  const nav = el('nav', 'sw-nav');
  if (config.brand || config.nav !== false || (config.cta && config.cta.label)) {
    const topbar = el('div', 'sw-topbar');
    if (config.brand) {
      const brand = el('a', 'sw-brand'); brand.href = config.brand.href || '#';
      brand.appendChild(el('span', 'sw-brand__mark'));
      const nm = el('span', 'sw-brand__name'); nm.textContent = config.brand.name || ''; brand.appendChild(nm);
      topbar.appendChild(brand);
    }
    if (config.nav !== false) topbar.appendChild(nav);
    if (config.cta && config.cta.label) {
      const c = el('a', 'sw-topcta'); c.href = config.cta.href || '#'; c.textContent = config.cta.label;
      topbar.appendChild(c);
    }
    extras.push(topbar);
  }

  const stage = find('.sw-stage') || el('div', 'sw-stage');
  const copylayer = find('.sw-copylayer') || el('div', 'sw-copylayer');
  const route = find('.sw-route') || el('div', 'sw-route');
  let hint = find('.sw-hint');
  if (!hint) {
    hint = el('div', 'sw-hint');
    const hintText = el('span'); hintText.textContent = config.hint || 'scroll'; hint.appendChild(hintText);
    hint.appendChild(el('i'));
  }
  const track = find('.sw-track') || el('div', 'sw-track');

  [sky, ...extras, stage, copylayer, route, hint].forEach(n => { if (!n.parentNode) viewport.appendChild(n); });
  if (!viewport.parentNode) container.appendChild(viewport);
  if (!track.parentNode) container.appendChild(track);

  // Segment scenes: server-rendered, each with its still.
  const scenes = stage.querySelectorAll('.sw-scene');
  SEGMENTS.forEach((s, i) => {
    const scene = scenes[i];
    scene.style.setProperty('--sw-accent', s.accent || '');
    scene.style.setProperty('--sw-fx', s.fx0 + '%');
    // Later segments stack above earlier ones: the incoming one dissolves in over the outgoing one during the
    // crossfade band (frames match, so the blend is invisible).
    scene.style.zIndex = String(100 + i);
    scene.dataset.seg = String(i);
    scene.dataset.kind = s.kind;
    s.el = scene;
    s.img = scene.querySelector('.sw-scene__still');
    s.stillReady = false;
    s.layers = [];   // clips of this leg, lightest first
    if (i === 0) stillLoaded(s);
  });

  /** The browser may paint an <img> before decoding it; count it only when it can really be shown. */
  function stillLoaded(s) {
    const done = () => { s.stillReady = true; wake(); if (s === SEGMENTS[0]) pump(); };
    s.img.decode().then(done, () => { if (s.img.complete && s.img.naturalWidth) done(); else s.img.addEventListener('load', done, { once: true }); });
  }
  function loadStill(s) {
    if (s.stillAsked || !s.img.dataset.src) return;
    s.stillAsked = true;
    s.img.parentElement.querySelectorAll('source[data-srcset]').forEach(x => { x.srcset = x.dataset.srcset; });
    s.img.src = s.img.dataset.src;
    stillLoaded(s);
  }

  // per-section copy / route / anchors
  const preCopies = copylayer.querySelectorAll('.sw-copy');
  const preDots = route.querySelectorAll('.sw-route__dot');
  const anchors = SECTIONS.map(s => (s.id && track.querySelector(`[data-sw-anchor="${cssEsc(s.id)}"]`)) || null);
  const copies = [], dots = [];
  SECTIONS.forEach((s, i) => {
    let c = preCopies.length === N ? preCopies[i] : null;
    if (!c) {
      c = el('article', 'sw-copy');
      c.innerHTML =
        `<span class="sw-copy__num">${pad(i + 1)} / ${pad(N)}</span>` +
        (s.eyebrow ? `<span class="sw-copy__eyebrow">${esc(s.eyebrow)}</span>` : '') +
        (s.title ? `<h2 class="sw-copy__title">${esc(s.title)}</h2>` : '') +
        (s.body ? `<p class="sw-copy__body">${esc(s.body)}</p>` : '') +
        (s.tags && s.tags.length ? `<ul class="sw-copy__tags">${s.tags.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '') +
        (s.cta ? `<div class="sw-copy__cta">${ctaBtns(s.cta)}</div>` : '');
      copylayer.appendChild(c);
    }
    c.style.setProperty('--sw-accent', s.accent || '');
    copies.push(c);

    let dot = preDots.length === N ? preDots[i] : null;
    if (!dot) {
      dot = el('button', 'sw-route__dot');
      dot.innerHTML = `<span class="sw-route__label">${esc(s.label || '')}</span><i></i>`;
      route.appendChild(dot);
    }
    // Anchor links scroll natively to the track anchor; buttons (built here) jump in JS.
    if (dot.tagName !== 'A' || !anchors[i]) {
      dot.addEventListener('click', (e) => { e.preventDefault(); jumpTo(i); });
    }
    dots.push(dot);

    if (config.nav !== false) {
      const b = el('button', 'sw-nav__item'); b.textContent = s.label || '';
      b.addEventListener('click', () => jumpTo(i)); nav.appendChild(b);
    }
  });

  // ---- math ----
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  let vh = window.innerHeight, top0 = 0, totalW = 0, activeIndex = -1;
  let laidOutW = window.innerWidth;

  function layout() {
    vh = window.innerHeight;
    laidOutW = window.innerWidth;
    top0 = container.getBoundingClientRect().top + (window.scrollY || window.pageYOffset);
    let off = 0;
    SEGMENTS.forEach(s => { s.start = off * vh; off += s.w; s.end = off * vh; });
    totalW = off;
    track.style.height = (totalW * vh + vh) + 'px';   // +1vh so the last flight completes
    SECTIONS.forEach((s, i) => { if (anchors[i]) anchors[i].style.top = anchorY(i) + 'px'; });
    container.__sw = { vh, top0, totalW, segments: SEGMENTS.map(({ kind, si, start, end }) => ({ kind, si, start, end })), legs: LEGS, get source() { return source; } };
    if (source && tall !== tallMQ.matches) resetClips();
    wake();
  }

  function anchorY(i) {
    if (i === 0) return 0;
    const seg = SECTIONS[i]._seg;
    return seg.start + (seg.end - seg.start) * 0.5;
  }

  function jumpTo(i) {
    window.scrollTo({ top: top0 + anchorY(i), behavior: reduce ? 'auto' : 'smooth' });
  }

  // ---- clips ----
  const LEGS = SEGMENTS.filter(s => s.sources);
  let source = null;            // codec name once chosen; 'h264' = <video> fallback
  let tall = tallMQ.matches;    // which crop the current clips use
  let inFlight = 0;
  const distance = s => (pos < s.start ? s.start - pos : (pos > s.end ? pos - s.end : 0));
  const files = s => s.sources[tall ? 'tall' : 'wide'][source] || [];   // from lightest to best
  const nearest = list => list.reduce((best, s) => (!best || distance(s) < distance(best) ? s : best), null);

  function progress() {
    const loaded = LEGS.filter(s => s.layers.some(c => c.complete)).length;
    const failed = LEGS.filter(s => s.layers.length && s.layers.every(c => c.failed)).length;
    container.dataset.loaded = loaded + '/' + LEGS.length;
    container.dispatchEvent(new CustomEvent('sw:progress', { detail: { loaded, failed, total: noVideo ? 0 : LEGS.length } }));
  }

  // Order: the light layer of every leg (3 at a time), then the full one (1 at a time, so the nearest leg gets all the
  // bandwidth). Nearest leg first, decided again before each download.
  function pump() {
    if (noVideo || !source) return;
    for (let layer = 0; layer < Math.max(...LEGS.map(s => files(s).length)); layer++) {
      const missing = LEGS.filter(s => s.layers.length === layer && files(s)[layer]);
      // The first still is what the visitor is looking at: until it is up, only one clip competes with it.
      const slots = layer === 0 && SEGMENTS[0].stillReady ? 3 : 1;
      while (missing.length && inFlight < slots) {
        const s = nearest(missing);
        missing.splice(missing.indexOf(s), 1);
        fetchLayer(s, layer);
      }
      if (missing.length) return;
      SEGMENTS.forEach(loadStill);
    }
  }

  async function fetchLayer(s, layer) {
    const clip = new (source === 'h264' ? VideoClip : CanvasClip)(files(s)[layer], wake);
    s.layers.push(clip);
    clip.el.style.zIndex = String(1 + layer);
    clip.el.style.objectPosition = s.fx0 + '% 50%';
    s.el.appendChild(clip.el);
    inFlight++;
    // A phone drops connections: keep trying while bytes arrive, and give up after 5 tries in a row without any.
    for (let attempt = 1, had = 0; ; attempt++) {
      try {
        await clip.load(layer === 0 ? 'high' : 'low');
        break;
      } catch (e) {
        if (clip.size > had) { had = clip.size; attempt = 1; }
        if (e.name !== 'AbortError' && attempt < 5) {
          await new Promise(r => setTimeout(r, 500 * 2 ** attempt));
          if (s.layers.includes(clip)) continue;
        }
        clip.failed = true;
        if (e.name !== 'AbortError') s.el.dataset.error = String(e && e.message || e);
        break;
      }
    }
    inFlight--;
    if (s.layers.includes(clip)) progress();
    wake();
    pump();
  }

  function resetClips() {
    tall = tallMQ.matches;
    LEGS.forEach(s => { s.layers.forEach(c => c.destroy()); s.layers = []; });
    progress();
    pump();
  }

  /** The browser said it could decode this codec and then could not: start over with the <video> fallback. */
  function checkDecoder() {
    if (source === 'h264' || !LEGS.some(s => s.layers.some(c => c.broken))) return;
    source = 'h264';
    resetClips();
  }

  /** Moves a leg's clips to `local` (0–1) and paints whatever is ready. */
  function drive(s, local) {
    const near = distance(s) < 1.2 * vh;
    if (!near) { s.layers.forEach(c => c.close()); return; }
    const usable = s.layers.filter(c => c.got && !c.failed);
    // The full layer takes over when it is complete; until then the light one shows the leg from end to end.
    const best = usable.filter(c => c.complete).pop() || usable[0];
    s.layers.forEach((c, k) => {
      const above = s.layers.slice(k + 1).find(x => x.shown);
      const covered = above && performance.now() - above.since > 400;
      // A lighter layer keeps moving until the better one has finished fading in over it.
      if (c !== best && (covered || !c.shown)) { c.close(); return; }
      if (c.failed) return;
      c.open();
      c.want(Math.round(local * (c.frames - 1)));
      const first = !c.shown;
      if (c.paint()) {
        const at = c.drawn / (c.frames - 1);
        c.el.style.objectPosition = (s.fx0 + (s.fx1 - s.fx0) * at).toFixed(3) + '% 50%';
        if (first) c.since = performance.now();
      }
      if (above) busy = true;
    });
    s.layers.forEach(c => c.el.classList.toggle('is-shown', c.shown));
  }

  // ---- frame loop: one smoothed scroll position drives frames, seams and copy ----
  const FOLLOW_MS = 84;         // time constant of the smoothing
  let pos = 0, last = 0, running = false, busy = false, held = null;

  function scrollPos() { return (window.scrollY || window.pageYOffset) - top0; }
  function wake() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(tick); } }

  function tick(now) {
    const goal = scrollPos(), gap = goal - pos, dt = Math.max(0, now - last);
    last = now;
    // Long jumps (a deep link, a restored position) land directly instead of racing through the whole walk.
    if (reduce || Math.abs(gap) < 0.5 || Math.abs(gap) > 2.5 * vh) pos = goal;
    else pos += gap * (1 - Math.exp(-dt / FOLLOW_MS));
    busy = false;
    render(pos);
    if (pos !== goal || busy) requestAnimationFrame(tick);
    else running = false;
  }

  function render(y) {
    checkDecoder();
    const fade = CROSSFADE * vh;
    let ci = 0;
    for (let i = 0; i < NSEG; i++) if (y >= SEGMENTS[i].start) ci = i;

    for (let i = 0; i < NSEG; i++) {
      const s = SEGMENTS[i];
      if (distance(s) < 2.4 * vh) loadStill(s);
      if (s.sources) drive(s, clamp((y - s.start) / (s.end - s.start)));
      s.painted = s.stillReady || s.layers.some(c => c.shown);
    }
    // Until the current segment has something to show, the last one that did stays on screen.
    if (SEGMENTS[ci].painted || !held) held = SEGMENTS[ci];
    for (let i = 0; i < NSEG; i++) {
      const s = SEGMENTS[i];
      const op = i === ci || s === held ? 1 : (s.painted ? smooth(1 - distance(s) / fade) : 0);
      if (op !== s.op) { s.op = op; s.el.style.opacity = op; }
    }

    let scrim = 0;
    for (let i = 0; i < N; i++) {
      const seg = SECTIONS[i]._seg;
      const pr = clamp((y - seg.start) / (seg.end - seg.start), 0, 1);
      const before = y < seg.start, after = y > seg.end;
      let cop;
      if (i === 0) cop = after ? 0 : smooth((1 - pr) / 0.35);            // greets on landing
      else if (i === N - 1) cop = before ? 0 : smooth(pr / 0.3);         // holds CTA at the end
      else cop = (before || after) ? 0 : smooth((0.5 - Math.abs(pr - 0.5)) / 0.25);
      const c = copies[i];
      c.style.opacity = cop;
      c.style.transform = reduce ? 'none' : `translate3d(0, ${((0.5 - pr) * 3).toFixed(3)}vh, 0)`;
      c.style.pointerEvents = cop > 0.5 ? 'auto' : 'none';
      c.style.visibility = cop > 0.001 ? 'visible' : 'hidden';
      scrim = Math.max(scrim, Math.min(1, cop * 1.6));   // the scrim leads the copy in and out
    }
    copylayer.style.setProperty('--sw-scrim', scrim.toFixed(3));

    const cur = SEGMENTS[ci];
    container.classList.toggle('is-waiting', !noVideo && !!cur.sources && !cur.layers.some(c => c.shown));
    const near = clamp(cur.kind === 'dive' ? cur.si
      : (((y - cur.start) / (cur.end - cur.start)) > 0.5 ? cur.si + 1 : cur.si), 0, N - 1);
    if (near !== activeIndex) {
      activeIndex = near;
      dots.forEach((d, k) => {
        d.classList.toggle('is-active', k === near);
        if (k === near) d.setAttribute('aria-current', 'step'); else d.removeAttribute('aria-current');
      });
      nav.querySelectorAll('.sw-nav__item').forEach((n, k) => n.classList.toggle('is-active', k === near));
      if (SECTIONS[near].accent) container.style.setProperty('--sw-accent', SECTIONS[near].accent);
      container.dataset.stop = String(near);
    }
    if (scrollbarFill) scrollbarFill.style.transform = `scaleX(${clamp(y / (totalW * vh))})`;
    hint.style.opacity = String(clamp(1 - y / (0.5 * vh)));
    if (particles) particles.style.transform = `translate3d(0, ${-y * 0.05}px, 0)`;
  }

  // The <video> fallback needs a touch on some phones (iOS Low Power Mode) before it can play and seek.
  function onGesture() {
    container.dataset.primed = '1';
    LEGS.forEach(s => s.layers.forEach(c => c.prime?.()));
  }
  window.addEventListener('pointerdown', onGesture, { passive: true });
  window.addEventListener('touchstart', onGesture, { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });

  if (particles) seedParticles(particles, reduce || coarse);
  window.addEventListener('scroll', wake, { passive: true });
  // Mobile browsers fire `resize` whenever the URL bar slides in/out; on touch only relayout
  // when the width actually changes (rotation also comes through orientationchange).
  function onResize() {
    if (coarse && window.innerWidth === laidOutW) return;
    layout();
  }
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', layout);
  window.addEventListener('load', layout);
  layout();
  pos = scrollPos();
  container.classList.add('is-mounted');
  progress();
  if (!noVideo && LEGS.length) {
    const [w, h] = config.size || [1920, 1080];
    pickSource(config.codecs || [], w, h, config.codec).then((name) => { source = name; tall = tallMQ.matches; pump(); });
  }
  // Deep link (e.g. /#reserva): anchors only get their position now, so scroll to it again.
  if (location.hash) {
    const target = anchors.find(a => a && '#' + a.id === decodeURIComponent(location.hash));
    if (target) window.scrollTo({ top: top0 + parseFloat(target.style.top || '0'), behavior: 'auto' });
  }

  // ---- helpers ----
  function el(tag, cls) { const n = document.createElement(tag); if (cls) n.className = cls; return n; }
  function pad(n) { return String(n).padStart(2, '0'); }
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function cssEsc(s) { return (window.CSS && CSS.escape) ? CSS.escape(s) : String(s).replace(/"/g, '\\"'); }
  function ctaBtns(cta) {
    let h = '';
    if (cta.primary) h += `<a class="sw-btn sw-btn--primary" href="${esc(cta.primary.href || '#')}">${esc(cta.primary.label)}</a>`;
    if (cta.secondary) h += `<a class="sw-btn sw-btn--ghost" href="${esc(cta.secondary.href || '#')}">${esc(cta.secondary.label)}</a>`;
    return h;
  }
}

function seedParticles(host, reduce) {
  if (!host || reduce) return;
  const kinds = ['dot', 'dot', 'ring'];
  const seeds = [7, 23, 41, 58, 71, 88, 12, 34, 52, 66, 83, 95, 18, 29, 47, 63, 77, 91, 5, 38, 55, 69, 82, 97];
  for (let k = 0; k < 20; k++) {
    const s = document.createElement('span');
    s.className = 'sw-pt sw-pt--' + kinds[k % kinds.length];
    s.style.left = seeds[k % seeds.length] + 'vw';
    s.style.top = ((seeds[(k * 3) % seeds.length] * 1.3) % 100) + 'vh';
    s.style.setProperty('--sw-sc', (0.5 + ((seeds[(k * 5) % seeds.length] % 60) / 60) * 1.1).toFixed(2));
    const dur = 14 + (seeds[(k * 7) % seeds.length] % 22);
    s.style.animationDuration = dur + 's';
    s.style.animationDelay = (-(seeds[(k * 2) % seeds.length] % dur)) + 's';
    host.appendChild(s);
  }
}

function injectCSS() {
  // The engine's CSS ships as a static stylesheet (src/styles/scroll-world.css, imported by global.css) so the
  // server-rendered markup is styled before this script runs. Nothing to inject.
}
