// 3D scroll motion: scroll-scrubbed video, login "scroll story", dashboard hero parallax,
// 3D reveal of cards/tables, and pointer tilt. Honors prefers-reduced-motion.
const Motion = (() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);

  const $ = (id) => document.getElementById(id);
  const scrubbers = [];
  let els = null;
  const last = {};

  // Ties a paused <video>'s currentTime to a 0..1 progress value, smoothed so it glides.
  function scrubVideo(video, getProgress) {
    const s = { video, get: getProgress, cur: 0, dur: 0 };
    const meta = () => { s.dur = video.duration || 0; };
    video.addEventListener('loadedmetadata', meta);
    if (video.readyState >= 1) meta();
    scrubbers.push(s);
  }

  function setVar(el, name, value) {
    const key = el.id + name;
    const v = value.toFixed(4);
    if (last[key] !== v) { last[key] = v; el.style.setProperty(name, v); }
  }

  const loginVisible = () => els.login.style.display !== 'none';

  function frame() {
    const y = window.scrollY;
    if (loginVisible()) {
      if (!reduce) {
        const range = Math.max(1, els.story.offsetHeight - window.innerHeight);
        const p = clamp(y / range);
        const a = clamp(p / 0.34);                     // headline flies toward the camera
        const b = easeOut(clamp((p - 0.4) / 0.4));     // sign-in card swings in
        setVar(els.stage, '--p', p);
        setVar(els.stage, '--a', a);
        setVar(els.stage, '--b', b);
        els.panel.classList.toggle('live', b > 0.55);
        els.loginP = p;
      }
    } else if (!reduce) {
      els.hsVal = clamp(y / 420);
      setVar(els.hero, '--hs', els.hsVal);
    }

    for (const s of scrubbers) {
      if (!s.dur || !s.video.offsetParent) continue;
      const target = clamp(s.get()) * s.dur * 0.995;
      s.cur += (target - s.cur) * 0.14;
      if (Math.abs(s.video.currentTime - s.cur) > 0.015 && !s.video.seeking) s.video.currentTime = s.cur;
    }
    requestAnimationFrame(frame);
  }

  // 3D reveal for freshly rendered content
  let io;
  function reveal(root) {
    const sel = '.stat-card, .data-table-wrapper, .requirement-item, .company-card, .cleaned-box, .empty-state, .file-upload-area, .main-content > h3, form[data-form]';
    const list = [...root.querySelectorAll(sel)].filter((el) => !el.parentElement.closest('.r3d'));
    if (reduce || !('IntersectionObserver' in window)) return;
    if (!io) {
      io = new IntersectionObserver((entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left);
        vis.forEach((e, i) => {
          const el = e.target;
          const d = Math.min(i, 8) * 80;
          el.style.transitionDelay = d + 'ms';
          el.classList.add('in');
          io.unobserve(el);
          setTimeout(() => { el.style.transitionDelay = ''; }, d + 1100);
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -5% 0px' });
    }
    list.forEach((el) => {
      el.classList.add('r3d');
      if (canHover && el.matches('.stat-card, .company-card') && !el.querySelector('.tilt-sheen')) {
        const sh = document.createElement('span');
        sh.className = 'tilt-sheen';
        el.appendChild(sh);
      }
      io.observe(el);
    });
  }

  // pointer tilt (delegated, desktop only)
  const TILT = '.stat-card, .company-card, [data-tilt]';
  function initTilt() {
    if (reduce || !canHover) return;
    document.addEventListener('pointermove', (e) => {
      const el = e.target.closest && e.target.closest(TILT);
      if (!el) return;
      if (el.classList.contains('r3d') && !el.classList.contains('in')) return;
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      el.style.setProperty('--rx', ((0.5 - py) * 10).toFixed(2) + 'deg');
      el.style.setProperty('--ry', ((px - 0.5) * 12).toFixed(2) + 'deg');
      el.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
      el.style.setProperty('--my', (py * 100).toFixed(1) + '%');
      el.classList.add('tilting');
    });
    document.addEventListener('pointerout', (e) => {
      const el = e.target.closest && e.target.closest(TILT);
      if (!el || (e.relatedTarget && el.contains(e.relatedTarget))) return;
      el.classList.remove('tilting');
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    });
  }

  const signinY = () => els.story.offsetHeight - window.innerHeight;
  function toSignin() { window.scrollTo({ top: signinY(), behavior: reduce ? 'auto' : 'smooth' }); }
  function jumpToSignin() { window.scrollTo(0, signinY()); }
  function toTop() { window.scrollTo(0, 0); }

  function init() {
    els = {
      login: $('loginSection'), story: $('story'), stage: $('stage'), panel: $('loginPanel'),
      hero: $('dashHero'), loginVideo: $('loginVideo'), dashVideo: $('dashVideo'), hsVal: 0, loginP: 0,
    };
    scrubVideo(els.loginVideo, () => els.loginP);
    scrubVideo(els.dashVideo, () => els.hsVal);

    $('navSignin').addEventListener('click', toSignin);
    $('heroCta').addEventListener('click', toSignin);
    // keyboard users tabbing into the sign-in card should land on it, not an off-screen one
    els.panel.addEventListener('focusin', () => { if (window.scrollY < signinY() - 4) toSignin(); });

    initTilt();
    requestAnimationFrame(frame);
  }

  // dashboard hero video loads lazily the first time someone signs in
  function loadDashVideo() {
    const v = els.dashVideo;
    if (!v.querySelector('source')) {
      v.poster = 'assets/hero-poster.jpg';
      v.preload = 'auto';
      v.innerHTML = '<source src="assets/hero-motion.webm" type="video/webm"><source src="assets/hero-motion.mp4" type="video/mp4">';
      v.load();
    }
  }

  return { init, reveal, toSignin, jumpToSignin, toTop, loadDashVideo, reduce };
})();
