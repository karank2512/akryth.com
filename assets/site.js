/* akryth: progressive enhancement only. every page reads fully without this file. */

/* gentle reveal: only sections that start below the fold wait for the reader; nothing hijacks scroll */
(() => {
  const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still || !('IntersectionObserver' in window)) return;
  const els = [...document.querySelectorAll('.reveal')];
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.remove('pending'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -8% 0px' });
  for (const el of els) {
    if (el.getBoundingClientRect().top > innerHeight) { el.classList.add('pending'); io.observe(el); }
  }
  /* safety net: never leave anything hidden for long */
  setTimeout(() => els.forEach((el) => el.classList.remove('pending')), 6000);
})();

/* user-paced walkthrough: tabs with arrow keys, previous and next buttons; no autoplay */
(() => {
  for (const root of document.querySelectorAll('[data-stepper]')) {
    const tabs = [...root.querySelectorAll('[role="tab"]')];
    const panels = [...root.querySelectorAll('[role="tabpanel"]')];
    const prev = root.querySelector('[data-step="prev"]');
    const next = root.querySelector('[data-step="next"]');
    const pos = root.querySelector('[data-step="pos"]');
    if (!tabs.length || tabs.length !== panels.length) continue;
    let cur = 0;
    const show = (i, focusTab) => {
      cur = Math.max(0, Math.min(tabs.length - 1, i));
      tabs.forEach((t, j) => {
        const on = j === cur;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        panels[j].hidden = !on;
      });
      if (prev) prev.disabled = cur === 0;
      if (next) next.disabled = cur === tabs.length - 1;
      if (pos) pos.textContent = `${cur + 1} of ${tabs.length}`;
      if (focusTab) tabs[cur].focus();
    };
    tabs.forEach((t, j) => {
      t.addEventListener('click', () => show(j, false));
      t.addEventListener('keydown', (e) => {
        const map = { ArrowRight: cur + 1, ArrowDown: cur + 1, ArrowLeft: cur - 1, ArrowUp: cur - 1, Home: 0, End: tabs.length - 1 };
        if (e.key in map) { e.preventDefault(); show((map[e.key] + tabs.length) % tabs.length, true); }
      });
    });
    if (prev) prev.addEventListener('click', () => show(cur - 1, false));
    if (next) next.addEventListener('click', () => show(cur + 1, false));
    root.classList.add('is-live');
    show(0, false);
  }
})();
