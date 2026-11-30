'use strict';
// Haqdaar landing behaviour: masthead collapse, scroll reveal, preview navigation and the
// Grainient preview background. Every section is readable without this script.
(() => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  // ---------- Masthead: expanded hero card at the top, compact bar after 90px ----------
  function initMasthead() {
    const head = document.getElementById('masthead');
    if (!head) return;
    const heroCollapse = head.querySelector('.hero-collapse');
    const heroActions = head.querySelector('.hero-actions');
    const menu = document.getElementById('mobile-menu');
    const menuBtn = head.querySelector('.menu-btn');
    let scrolled = false;
    let menuOpen = false;

    const apply = () => {
      head.dataset.state = scrolled ? 'scrolled' : 'home';
      const heroOpen = !scrolled && !menuOpen;
      heroCollapse.dataset.open = String(heroOpen);
      // The headline stays in the accessibility tree; only its actions leave the tab order when hidden.
      heroActions.inert = !heroOpen;
      menu.dataset.open = String(menuOpen);
      menu.inert = !menuOpen;
      menuBtn.setAttribute('aria-expanded', String(menuOpen));
      menuBtn.setAttribute('aria-label', menuOpen ? 'Close menu' : 'Open menu');
    };
    const update = () => {
      const next = window.scrollY >= 90;
      if (next !== scrolled) { scrolled = next; apply(); }
    };
    menuBtn.addEventListener('click', () => { menuOpen = !menuOpen; apply(); });
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) { menuOpen = false; apply(); } });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menuOpen) { menuOpen = false; apply(); menuBtn.focus(); }
    });
    window.addEventListener('scroll', update, { passive: true });
    scrolled = window.scrollY >= 90;
    apply();
  }

  // ---------- Scroll reveal: a short rise and fade, once ----------
  function initReveal() {
    const items = document.querySelectorAll('.reveal');
    if (reduced.matches || !('IntersectionObserver' in window)) { items.forEach((el) => el.classList.add('is-in')); return; }
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) { entry.target.classList.add('is-in'); io.unobserve(entry.target); }
      }
    }, { rootMargin: '0px 0px -40px 0px' });
    items.forEach((el) => io.observe(el));
  }

  // ---------- Previews: one pane at a time, labelled previous/next, arrow keys ----------
  function initPreviews() {
    const root = document.querySelector('[data-previews]');
    if (!root) return;
    const panes = Array.from(root.querySelectorAll('.pv'));
    const controls = root.querySelector('.pv-controls');
    const [prev, next] = controls.querySelectorAll('.pv-btn');
    const pos = controls.querySelector('.pv-pos');
    let index = panes.findIndex((p) => p.id === 'pv-evidence');
    if (index < 0) index = 0;

    const show = (i, moveFocus) => {
      index = Math.max(0, Math.min(panes.length - 1, i));
      panes.forEach((p, k) => {
        const on = k === index;
        p.setAttribute('aria-hidden', String(!on));
        p.inert = !on;
      });
      const before = panes[index - 1];
      const after = panes[index + 1];
      prev.disabled = !before;
      next.disabled = !after;
      prev.querySelector('.pv-btn-label').textContent = before ? `Previous: ${before.dataset.title}` : 'Previous';
      next.querySelector('.pv-btn-label').textContent = after ? `Next: ${after.dataset.title}` : 'Next';
      pos.textContent = `${index + 1} of ${panes.length} · ${panes[index].dataset.title}`;
      if (moveFocus) {
        const target = moveFocus === 'next' && next.disabled ? prev : moveFocus === 'prev' && prev.disabled ? next : null;
        if (target) target.focus();
      }
    };

    root.classList.add('is-live');
    controls.hidden = false;
    prev.addEventListener('click', () => show(index - 1, 'prev'));
    next.addEventListener('click', () => show(index + 1, 'next'));
    root.addEventListener('keydown', (e) => {
      if (e.target.closest('input, textarea')) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(index - 1, 'prev'); }
      if (e.key === 'ArrowRight') { e.preventDefault(); show(index + 1, 'next'); }
    });
    show(index, false);
  }

  // ---------- Grainient background (React Bits), bounded to the preview stage ----------
  // Static fallback stays in place for reduced motion, missing WebGL2 or a failed start.
  function initGrainient() {
    const host = document.querySelector('[data-grainient]');
    if (!host || reduced.matches) return;
    let unmount = null;
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      try {
        if (!window.HaqdaarGrainient || !document.createElement('canvas').getContext('webgl2')) return;
        unmount = window.HaqdaarGrainient.mount(host, {
          colors: ['#101614', '#1f3b33', '#0f5c55', '#9a6a24', '#d9b27a'],
          type: 'linear',
          angle: 120,
          speed: 0.35,
          flow: 0.55,
          softness: 1,
          silk: 0.2,
          grainAmount: 0.05,
          grainSize: 1.2,
          grainAnimated: false,
          contrast: 0.95,
          saturation: 0.85,
          interactive: false,
          clickSwirl: false,
          intro: false,
          dpr: 1
        });
        if (unmount) host.dataset.renderer = 'webgl';
      } catch {
        unmount = null;
      }
    };
    // Start only once the stage is near the viewport and the page is idle, so it never delays the CTA.
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      const go = () => start();
      if ('requestIdleCallback' in window) window.requestIdleCallback(go, { timeout: 1200 }); else setTimeout(go, 300);
    }, { rootMargin: '200px 0px' });
    io.observe(host);
    const stop = () => {
      if (unmount) { unmount(); unmount = null; delete host.dataset.renderer; }
    };
    window.addEventListener('pagehide', stop);
    const onMotion = () => { if (reduced.matches) stop(); };
    if (reduced.addEventListener) reduced.addEventListener('change', onMotion);
  }

  function boot() {
    initMasthead();
    initReveal();
    initPreviews();
    initGrainient();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
