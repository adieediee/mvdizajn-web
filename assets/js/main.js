/* MV DIZAJN – interactions and motion. Rules: DESIGN-RULES.md, section 6. */
(() => {
  const root = document.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const q = (sel, ctx = document) => ctx.querySelector(sel);
  const qa = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
  const hasGsap = Boolean(window.gsap && window.ScrollTrigger);
  const animate = hasGsap && !reduceMotion;

  /* ---------- Page transitions (CSS veil on <html>, see components.css) ---------- */
  const VEIL_MS = 600;
  // Arrived through the transition: the page must be finished when the sand lifts,
  // so entrance animations are skipped and anything already in view is set to its end state.
  const entering = root.classList.contains('is-entering');

  // Arriving: stay under the sand until fonts and the photos in the first screen are ready, max 1.5 s
  if (entering) {
    const inView = qa('img').filter((img) => {
      const r = img.getBoundingClientRect();
      return r.bottom > 0 && r.top < window.innerHeight && r.width > 0;
    });
    inView.forEach((img) => { img.loading = 'eager'; });
    const waits = [
      document.fonts ? document.fonts.ready : null,
      ...inView.map((img) => (img.decode ? img.decode().catch(() => {}) : null)),
    ];
    Promise.race([Promise.all(waits), new Promise((r) => setTimeout(r, 1500))]).then(() => {
      root.classList.add('is-entered');
      setTimeout(() => root.classList.remove('is-entering', 'is-entered'), VEIL_MS + 100);
    });
  }

  // Leaving: links to another page of the site grow the sand frame, then navigate
  if (!reduceMotion) {
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest('a[href]');
      if (!a || a.target || a.hasAttribute('download')) return;
      const url = new URL(a.href, location.href);
      if (!/^(https?|file):$/.test(url.protocol) || url.host !== location.host) return;
      if (url.pathname === location.pathname && url.search === location.search) return; // same page
      e.preventDefault();
      if (root.classList.contains('is-leaving')) return;
      root.classList.add('is-leaving');
      try { sessionStorage.setItem('mv-veil', '1'); } catch (err) { /* no storage: next page just loads */ }
      setTimeout(() => { location.href = url.href; }, VEIL_MS);
    });
    // Back/forward from the page cache: don't come back to a covered page
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) root.classList.remove('is-leaving', 'is-entering', 'is-entered');
    });
  }

  /* ---------- Footer year ---------- */
  qa('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });

  /* ---------- Header: solid after hero, hide on scroll down ---------- */
  const header = q('[data-header]');
  const hero = q('[data-hero]');
  let lastY = window.scrollY;

  function updateHeader() {
    const y = window.scrollY;
    const heroEnd = hero ? hero.offsetHeight - header.offsetHeight : -1; // subpages: always solid
    header.classList.toggle('is-solid', y > heroEnd);
    if (Math.abs(y - lastY) > 4) {
      const goingDown = y > lastY;
      const menuOpen = header.classList.contains('is-menu-open');
      header.classList.toggle('is-hidden', goingDown && y > heroEnd * 0.6 && !menuOpen);
      lastY = y;
    }
  }
  window.addEventListener('scroll', updateHeader, { passive: true });
  updateHeader();

  /* ---------- Mobile menu ---------- */
  const toggle = q('[data-menu-toggle]');
  const menu = q('[data-mobile-menu]');

  function setMenu(open) {
    toggle.setAttribute('aria-expanded', String(open));
    q('.menu-toggle__label', toggle).textContent = open ? 'Zavrieť' : 'Menu';
    menu.hidden = !open;
    header.classList.toggle('is-menu-open', open);
    document.body.style.overflow = open ? 'hidden' : '';
  }
  toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.hidden) { setMenu(false); toggle.focus(); }
  });

  /* ---------- Services (tabs) ---------- */
  initServices();

  function initServices() {
    const wrap = q('[data-services]');
    if (!wrap) return;
    const tabs = qa('[role="tab"]', wrap);
    const panels = tabs.map((t) => document.getElementById(t.getAttribute('aria-controls')));
    const canHover = window.matchMedia('(hover: hover)').matches;
    let current = 0;

    // JS takes over visibility (CSS classes), so drop the no-JS fallback attribute
    panels.forEach((p) => { p.hidden = false; });

    function activate(i, focus = false) {
      if (i === current) { if (focus) tabs[i].focus(); return; }
      const prev = panels[current];
      const next = panels[i];

      tabs[current].classList.remove('is-active');
      tabs[current].setAttribute('aria-selected', 'false');
      tabs[current].tabIndex = -1;
      tabs[i].classList.add('is-active');
      tabs[i].setAttribute('aria-selected', 'true');
      tabs[i].tabIndex = 0;
      if (focus) tabs[i].focus();

      panels.forEach((p) => p.classList.remove('is-leaving'));
      prev.classList.remove('is-active');
      next.classList.add('is-active');
      current = i;

      if (!animate) return;

      // Text never overlaps: old text fades out first, new text comes in after it.
      const textOf = (p) => qa('p, .btn', p);
      const nextText = textOf(next);
      const prevText = textOf(prev);
      panels.forEach((p) => {
        if (p !== prev && p !== next) { gsap.killTweensOf(textOf(p)); gsap.set(textOf(p), { autoAlpha: 0 }); }
      });
      gsap.killTweensOf([...prevText, ...nextText]);
      gsap.set(nextText, { autoAlpha: 0, y: 8 });
      gsap.to(prevText, { autoAlpha: 0, duration: 0.15, ease: 'power1.out' });
      gsap.to(nextText, { autoAlpha: 1, y: 0, duration: 0.4, ease: 'power3.out', stagger: 0.04, delay: 0.18 });

      // Photo: new one is revealed from the bottom over the previous one.
      prev.classList.add('is-leaving');
      const media = q('.service-panel__media', next);
      const img = q('img', media);
      gsap.killTweensOf([media, img]);
      gsap.fromTo(media,
        { clipPath: 'inset(100% 0% 0% 0%)' },
        {
          clipPath: 'inset(0% 0% 0% 0%)', duration: 0.7, ease: 'power3.inOut',
          onComplete: () => prev.classList.remove('is-leaving'),
        });
      gsap.fromTo(img, { scale: 1.15 }, { scale: 1, duration: 1, ease: 'power3.out' });
    }

    // Small hover delay so sweeping the mouse across the list doesn't flicker.
    let hoverTimer = null;
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => { clearTimeout(hoverTimer); activate(i); });
      if (canHover) {
        tab.addEventListener('mouseenter', () => {
          clearTimeout(hoverTimer);
          hoverTimer = setTimeout(() => activate(i), 90);
        });
        tab.addEventListener('mouseleave', () => clearTimeout(hoverTimer));
      }
      tab.addEventListener('keydown', (e) => {
        const keys = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
        if (e.key in keys) {
          e.preventDefault();
          activate((current + keys[e.key] + tabs.length) % tabs.length, true);
        } else if (e.key === 'Home') {
          e.preventDefault(); activate(0, true);
        } else if (e.key === 'End') {
          e.preventDefault(); activate(tabs.length - 1, true);
        }
      });
    });
  }

  /* ---------- In-page links land where the snap would put them (heading under the header) ---------- */
  function yOf(el) { return el.getBoundingClientRect().top + window.scrollY; }
  function sectionY(section) {
    const head = q('.section-head, .about__intro', section);
    const offset = header.offsetHeight + 32;
    return Math.max(0, Math.round(head ? yOf(head) - offset : yOf(section)));
  }
  qa('a[href^="#"]:not(.skip-link)').forEach((a) => {
    a.addEventListener('click', (e) => {
      const target = q(a.getAttribute('href'));
      if (!target) return;
      e.preventDefault();
      window.scrollTo({ top: sectionY(target), behavior: reduceMotion ? 'auto' : 'smooth' });
    });
  });

  /* ---------- Projects: filter by category ---------- */
  initFilter();

  function initFilter() {
    const grid = q('[data-project-grid]');
    const chips = qa('[data-filter]');
    if (!grid || !chips.length) return;
    const tiles = qa('.project-tile', grid);
    const empty = q('[data-grid-empty]');

    chips.forEach((chip) => {
      chip.addEventListener('click', () => {
        const key = chip.dataset.filter;
        chips.forEach((c) => {
          const on = c === chip;
          c.classList.toggle('is-active', on);
          c.setAttribute('aria-pressed', String(on));
        });
        const shown = tiles.filter((t) => key === '*' || t.dataset.category === key);
        tiles.forEach((t) => { t.hidden = !shown.includes(t); });
        if (empty) empty.hidden = shown.length > 0;
        if (animate) {
          gsap.fromTo(shown, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: 'power3.out', stagger: 0.06 });
          ScrollTrigger.refresh();
        }
      });
    });
  }

  /* ---------- Project detail: lightbox gallery ---------- */
  initLightbox();

  function initLightbox() {
    const dialog = q('[data-lightbox]');
    const items = qa('[data-lightbox-index]');
    if (!dialog || !items.length || typeof dialog.showModal !== 'function') return;
    const img = q('[data-lightbox-img]', dialog);
    const count = q('[data-lightbox-count]', dialog);
    let index = 0;

    function show(i) {
      index = (i + items.length) % items.length;
      const source = q('img', items[index]);
      img.src = source.currentSrc || source.src;
      img.alt = source.alt;
      count.textContent = `${index + 1} / ${items.length}`;
      if (animate) gsap.fromTo(img, { autoAlpha: 0, scale: 0.98 }, { autoAlpha: 1, scale: 1, duration: 0.45, ease: 'power3.out' });
    }

    items.forEach((item, i) => item.addEventListener('click', () => { show(i); dialog.showModal(); }));
    q('[data-lightbox-prev]', dialog).addEventListener('click', () => show(index - 1));
    q('[data-lightbox-next]', dialog).addEventListener('click', () => show(index + 1));
    q('[data-lightbox-close]', dialog).addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') show(index + 1);
      if (e.key === 'ArrowLeft') show(index - 1);
    });
  }

  /* ---------- Contact: inquiry form (validation + simulated send in the static version) ---------- */
  initForm();

  function initForm() {
    const form = q('[data-form]');
    if (!form) return;
    const done = q('[data-form-done]');

    // Chosen files, in Slovak (the browser's own label would be in its UI language)
    const fileInput = q('[data-file-input]', form);
    const fileNames = q('[data-file-names]', form);
    if (fileInput && fileNames) {
      fileInput.addEventListener('change', () => {
        const n = fileInput.files.length;
        if (n === 0) fileNames.textContent = 'Žiadny súbor';
        else if (n === 1) fileNames.textContent = fileInput.files[0].name;
        else fileNames.textContent = `${n} ${n < 5 ? 'súbory' : 'súborov'}`;
      });
    }
    const controls = qa('input[required], select[required], textarea[required]', form);

    const isValid = (el) => (el.type === 'checkbox' ? el.checked : el.checkValidity() && el.value.trim() !== '');
    function mark(el, ok) {
      const field = el.closest('.field');
      field.classList.toggle('is-invalid', !ok);
      el.setAttribute('aria-invalid', String(!ok));
      const err = q('.field__error', field);
      if (err) el.setAttribute('aria-describedby', err.id);
    }

    controls.forEach((el) => {
      const evt = el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(evt, () => { if (el.closest('.field').classList.contains('is-invalid')) mark(el, isValid(el)); });
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      let firstInvalid = null;
      controls.forEach((el) => {
        const ok = isValid(el);
        mark(el, ok);
        if (!ok && !firstInvalid) firstInvalid = el;
      });
      if (firstInvalid) { firstInvalid.focus(); return; }
      // Static prototype: real sending (and the confirmation e-mail) comes with WordPress.
      form.hidden = true;
      done.hidden = false;
      done.focus();
      if (animate) gsap.from(done, { autoAlpha: 0, y: 16, duration: 0.6, ease: 'power3.out' });
    });
  }

  /* ---------- Everything below needs GSAP and allowed motion ---------- */
  if (!animate) {
    root.classList.remove('is-intro');
    root.classList.add('is-ready');
    return;
  }

  gsap.registerPlugin(ScrollTrigger);
  if (window.SplitText) gsap.registerPlugin(SplitText);

  /* Section snapping is native CSS (scroll-snap-type: y proximity), see components.css */

  /* 1. Intro: photo grows from a small frame, then the title rises, then the rest */
  function playIntro() {
    const media = q('[data-hero-media]');
    const img = q('img', media);
    const lines = qa('[data-hero-title] .line > span');
    const aside = q('[data-hero-aside]');

    const tl = gsap.timeline();
    tl.fromTo(media,
      { clipPath: 'inset(34% 38% 34% 38%)' },
      { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.3, ease: 'power3.inOut' }, 0.1)
      .fromTo(img, { scale: 1.35 }, { scale: 1, duration: 1.5, ease: 'power3.inOut' }, 0.1)
      // y: 0 resets the px offset GSAP reads from the CSS start state
      .fromTo(lines, { y: 0, yPercent: 115 }, { yPercent: 0, duration: 1.1, ease: 'power4.out', stagger: 0.08 }, 0.95)
      .fromTo(header, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.8, ease: 'power3.out', clearProps: 'opacity,visibility' }, 1.3)
      .fromTo(aside, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'power3.out' }, 1.4);

    root.classList.remove('is-intro');
  }

  const heroImg = q('[data-hero-media] img');
  const imgReady = heroImg && heroImg.decode ? heroImg.decode().catch(() => {}) : Promise.resolve();
  const fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();
  const timeout = new Promise((resolve) => setTimeout(resolve, 1500));
  if (root.classList.contains('is-intro')) {
    Promise.race([Promise.all([imgReady, fontsReady]), timeout]).then(playIntro);
  }

  /* Subpage title: rises out of its mask on load (CSS holds it down until then) */
  const pageTitle = qa('[data-title] .line > span');
  if (pageTitle.length) {
    if (entering) {
      root.classList.add('is-ready'); // already in place under the sand
    } else {
      fontsReady.then(() => {
        gsap.fromTo(pageTitle, { y: 0, yPercent: 115 }, {
          yPercent: 0, duration: 1.1, ease: 'power4.out', stagger: 0.08, delay: 0.1,
          onStart: () => root.classList.add('is-ready'),
        });
        gsap.from('.page-head__lead, .facts', { autoAlpha: 0, y: 16, duration: 0.8, ease: 'power3.out', delay: 0.45 });
      });
    }
  } else {
    root.classList.add('is-ready');
  }

  /* Text reveals: lines rise out of a mask, once */
  fontsReady.then(() => {
    if (window.SplitText) {
      qa('[data-split]').forEach((el) => {
        SplitText.create(el, {
          type: 'lines',
          mask: 'lines',
          autoSplit: true,
          onSplit: (self) => {
            // give the masks room for accents above and descenders (y, j, p) below
            (self.masks || []).forEach((m) => {
              m.style.padding = '0.14em 0 0.16em';
              m.style.margin = '-0.14em 0 -0.16em';
            });
            return gsap.from(self.lines, {
            yPercent: 110,
            duration: 1.1,
            ease: 'power4.out',
            stagger: 0.08,
            scrollTrigger: { trigger: el, start: 'top 85%', once: true },
            });
          },
        });
      });
    }
    ScrollTrigger.refresh();
    // Arrived through the transition: whatever is already in view starts finished
    if (entering) {
      ScrollTrigger.getAll().forEach((st) => {
        if (!st.vars.scrub && st.animation && st.progress > 0) st.animation.progress(1);
      });
    }
  });

  const mm = gsap.matchMedia();
  mm.add({ desktop: '(min-width: 768px)', mobile: '(max-width: 767px)' }, (ctx) => {
    /* 2. Statement photos: each moves at its own speed, always beside the text */
    const factor = ctx.conditions.desktop ? 1 : 0.35;
    /* About page: the strip of photos slides sideways while the page scrolls (desktop) */
    const strip = q('[data-strip]');
    if (strip && ctx.conditions.desktop) {
      const viewport = q('[data-strip-viewport]', strip);
      const track = q('[data-strip-track]', strip);
      const distance = () => Math.max(0, track.scrollWidth - viewport.clientWidth);
      strip.classList.add('is-pinned');
      gsap.to(track, {
        x: () => -distance(),
        ease: 'none',
        scrollTrigger: {
          trigger: viewport,
          start: 'center center',
          end: () => `+=${distance()}`,
          pin: true,
          scrub: 0.6,
          invalidateOnRefresh: true,
        },
      });
    }

    const statement = q('[data-statement]');
    if (!statement) return () => strip && strip.classList.remove('is-pinned');
    qa('[data-speed]', statement).forEach((el) => {
      const s = parseFloat(el.dataset.speed) * factor * 100;
      gsap.fromTo(el, { yPercent: s }, {
        yPercent: -s,
        ease: 'none',
        scrollTrigger: { trigger: statement, start: 'top bottom', end: 'bottom top', scrub: 0.6 },
      });
    });
  });

  /* 3. Project cards: light parallax on the photo (titles are pinned with CSS) */
  qa('.project-card').forEach((card) => {
    const img = q('.project-card__media img', card);
    gsap.fromTo(img, { yPercent: -8 }, {
      yPercent: 8,
      ease: 'none',
      scrollTrigger: { trigger: card, start: 'top bottom', end: 'bottom top', scrub: 0.6 },
    });
  });

  /* Numbers: cells come in one after another */
  const stats = q('[data-stats]');
  if (stats) {
    gsap.from(qa('.stats__cell', stats), {
      autoAlpha: 0,
      y: 24,
      duration: 0.8,
      ease: 'power3.out',
      stagger: 0.08,
      scrollTrigger: { trigger: stats, start: 'top 85%', once: true },
    });
  }

  /* Project detail: big photo parallax */
  const projectHero = q('[data-project-hero] img');
  if (projectHero) {
    gsap.fromTo(projectHero, { yPercent: -7 }, {
      yPercent: 0,
      ease: 'none',
      scrollTrigger: { trigger: projectHero.parentElement, start: 'top bottom', end: 'bottom top', scrub: 0.6 },
    });
  }

  /* Tiles, gallery photos, steps: fade up as they enter, once */
  qa('.project-tile, .gallery__item, .step, .service-row__body').forEach((el) => {
    gsap.from(el, {
      autoAlpha: 0,
      y: 24,
      duration: 0.8,
      ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 90%', once: true },
    });
  });

  /* Archive list: one stagger for the whole list */
  const archive = q('.archive__list');
  if (archive) {
    gsap.from(qa('.archive__item', archive), {
      autoAlpha: 0,
      y: 12,
      duration: 0.6,
      ease: 'power3.out',
      stagger: 0.015,
      scrollTrigger: { trigger: archive, start: 'top 85%', once: true },
    });
  }

  /* Tally (O mne): count up to 60, bars grow from the left */
  const tally = q('[data-tally]');
  if (tally) {
    const num = q('.tally__num', tally);
    const total = { v: 0 };
    const target = parseInt(num.textContent, 10);
    num.textContent = '0';
    const tl = gsap.timeline({ scrollTrigger: { trigger: tally, start: 'top 75%', once: true } });
    tl.to(total, {
      v: target,
      duration: 1.4,
      ease: 'power2.out',
      onUpdate: () => { num.textContent = Math.round(total.v); },
    })
      .from(qa('.tally__bar', tally), { scaleX: 0, duration: 1.1, ease: 'power3.out', stagger: 0.08 }, 0.1)
      .from(qa('.tally__count', tally), { autoAlpha: 0, duration: 0.5, stagger: 0.08 }, 0.4);
  }

  /* Photos: reveal from the bottom */
  qa('.about__img, .services__panels, .service-row__img, .intro-me__img').forEach((el) => {
    gsap.fromTo(el,
      { clipPath: 'inset(100% 0% 0% 0%)' },
      {
        clipPath: 'inset(0% 0% 0% 0%)',
        duration: 1.2,
        ease: 'power3.inOut',
        scrollTrigger: { trigger: el, start: 'top 85%', once: true },
      });
  });

  window.addEventListener('load', () => ScrollTrigger.refresh());
})();
