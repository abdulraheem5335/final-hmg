import { api } from './api.js';
import { formatPrice, friendlyTime, dayName, escapeHtml } from './format.js';

/* ============================================================
   UTILITIES
   ============================================================ */
const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
const lowPower = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2);
const allowMotion = !isCoarsePointer && !lowPower;
const hasGSAP = typeof window.gsap !== 'undefined';
const hasScrollTrigger = typeof window.ScrollTrigger !== 'undefined';

if (hasGSAP && hasScrollTrigger) { gsap.registerPlugin(ScrollTrigger); }
if (hasGSAP && allowMotion) { document.documentElement.classList.add('js-anim'); }
if (!allowMotion) { document.documentElement.classList.add('no-motion'); }

/* ============================================================
   FOOTER YEAR
   ============================================================ */
function setFooterYear() {
  const el = document.querySelector('[data-year]');
  if (el) el.textContent = new Date().getFullYear();
}

/* ============================================================
   NAV
   ============================================================ */
function initNav() {
  const burger = document.getElementById('burgerBtn');
  const drawer = document.getElementById('drawer');
  if (burger && drawer) {
    burger.addEventListener('click', () => {
      const isOpen = document.documentElement.classList.toggle('drawer-open');
      burger.setAttribute('aria-expanded', String(isOpen));
    });
    drawer.querySelectorAll('a[data-drawer-link], a[href^="book"]').forEach((a) =>
      a.addEventListener('click', () => {
        document.documentElement.classList.remove('drawer-open');
        burger.setAttribute('aria-expanded', 'false');
      })
    );
  }

  const nav = document.getElementById('siteNav');
  if (nav) {
    const onScroll = () => { nav.classList.toggle('scrolled', window.scrollY > 40); };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }
}

/* ============================================================
   SETTINGS (cached)
   ============================================================ */
let settingsCache = null;
async function getSettings() {
  if (settingsCache) return settingsCache;
  try {
    const { data } = await api.get('/settings');
    settingsCache = data;
  } catch {
    settingsCache = { businessName: 'HMG by Salman', whatsapp: '', phone: '', email: '', currency: 'PKR' };
  }
  return settingsCache;
}

async function hydrateFooterAndSettings() {
  const settings = await getSettings();
  document.querySelectorAll('[data-settings-whatsapp-link]').forEach((el) => {
    const digits = (settings.whatsapp || '').replace(/[^\d]/g, '');
    if (digits) el.href = `https://wa.me/${digits}`;
  });
  document.querySelectorAll('[data-settings-phone]').forEach((el) => {
    if (settings.phone) el.textContent = settings.phone;
  });
  document.querySelectorAll('[data-settings-phone-link]').forEach((el) => {
    if (settings.phone) el.href = `tel:${settings.phone}`;
  });
  document.querySelectorAll('[data-settings-email]').forEach((el) => {
    if (settings.email) { el.textContent = settings.email; el.href = `mailto:${settings.email}`; }
  });
  document.querySelectorAll('[data-settings-instagram]').forEach((el) => {
    if (settings.instagram) el.href = settings.instagram;
  });
  document.querySelectorAll('[data-hero-headline]').forEach((el) => {
    if (settings.content?.hero?.headline) el.textContent = settings.content.hero.headline;
  });
  document.querySelectorAll('[data-hero-description]').forEach((el) => {
    if (settings.content?.hero?.description) el.textContent = settings.content.hero.description;
  });
  return settings;
}

/* ============================================================
   SERVICES PREVIEW (API-driven, uses svc-card classes)
   ============================================================ */
async function renderServicesPreview() {
  const el = document.querySelector('[data-services-preview]');
  if (!el) return;
  try {
    const { data } = await api.get('/services');
    const settings = await getSettings();
    const preview = data.slice(0, 6);
    if (!preview.length) {
      el.innerHTML = '<p class="state-msg">Services will appear here shortly.</p>';
      return;
    }
    el.innerHTML = preview.map((s) => svcCardHtml(s, settings.currency, { compact: true })).join('');
  } catch {
    el.innerHTML = '<p class="state-msg">We couldn\u2019t load services right now.</p>';
  }
}

/** Shared service-card markup - used here for the homepage preview (compact:
 *  true, shorter link CTA) and imported by services.js for the full menu
 *  page (compact: false, full-width button). One implementation means an
 *  image or layout fix only has to be made in one place. */
export function svcCardHtml(s, currency, { compact = false } = {}) {
  const imageHtml = s.image
    ? `<img class="svc-card__img" src="${escapeHtml(s.image)}" alt="${escapeHtml(s.name)}" loading="lazy" />`
    : '';
  const cta = compact
    ? `<a class="book-mini" href="book.html?service=${encodeURIComponent(s._id)}">Book This Service →</a>`
    : `<a class="btn btn--dark btn--full" href="book.html?service=${encodeURIComponent(s._id)}" style="margin-top:18px;">Book This Service</a>`;
  return `
    <div class="svc-card">
      ${imageHtml}
      <span class="cat">${escapeHtml(s.category)}</span>
      <h3>${escapeHtml(s.name)}</h3>
      <p class="desc">${escapeHtml(s.description || '')}</p>
      <div class="card-foot">
        <span class="meta">${s.duration} MIN</span>
        <span class="book-mini">${formatPrice(s.price, currency)}</span>
      </div>
      ${cta}
    </div>`;
}

/* ============================================================
   BRANCHES PREVIEW (API-driven)
   ============================================================ */
async function renderBranchesPreview() {
  const el = document.querySelector('[data-branches-preview]');
  if (!el) return;
  try {
    const { data } = await api.get('/branches');
    if (!data.length) {
      el.innerHTML = '<p class="state-msg">Branches will appear here shortly.</p>';
      return;
    }
    el.innerHTML = data.map((b) => branchCardHtml(b)).join('');
  } catch {
    el.innerHTML = '<p class="state-msg">We couldn\u2019t load branches right now.</p>';
  }
}

export function branchCardHtml(b) {
  const todayInfo = b.today;
  let statusHtml = '';
  if (todayInfo) {
    if (todayInfo.isClosed) {
      statusHtml = `<span class="status-dot is-closed"></span> Closed today`;
    } else {
      statusHtml = `<span class="status-dot"></span> Open today · ${friendlyTime(todayInfo.open)} – ${friendlyTime(todayInfo.close)}`;
    }
  }
  return `
    <div class="branch-card">
      <div class="branch-card__image">${b.image ? `<img src="${escapeHtml(b.image)}" alt="${escapeHtml(b.name)}" loading="lazy" />` : escapeHtml(b.name.split('—')[0].trim())}</div>
      <div class="branch-card__body">
        <h3>${escapeHtml(b.name)}</h3>
        <div class="branch-card__addr">${escapeHtml(b.address)}, ${escapeHtml(b.city)}</div>
        <div class="branch-card__status">${statusHtml}</div>
        <div class="branch-card__actions">
          ${b.googleMapsUrl ? `<a class="btn btn--outline" href="${escapeHtml(b.googleMapsUrl)}" target="_blank" rel="noopener">Directions</a>` : ''}
          ${b.phone ? `<a class="btn btn--outline" href="tel:${escapeHtml(b.phone)}">Call</a>` : ''}
          <a class="btn btn--primary" href="book.html?branch=${encodeURIComponent(b._id)}">Book Here</a>
        </div>
      </div>
    </div>`;
}

/* ============================================================
   GALLERY PREVIEW (API-driven)
   ============================================================ */
async function renderGalleryPreview() {
  const el = document.querySelector('[data-gallery-preview]');
  if (!el) return;
  try {
    const { data } = await api.get('/gallery');
    if (!data.length) {
      el.innerHTML = '<p class="state-msg">Gallery photos will appear here shortly.</p>';
      return;
    }
    el.innerHTML = data
      .slice(0, 8)
      .map(
        (img) => `
      <div class="gallery-card">
        <img src="${escapeHtml(img.imageUrl)}" alt="${escapeHtml(img.altText)}" loading="lazy" />
        <span class="gallery-card__cat">${escapeHtml(img.category)}</span>
      </div>`
      )
      .join('');
  } catch {
    el.innerHTML = '<p class="state-msg">We couldn\u2019t load the gallery right now.</p>';
  }
}

/* ============================================================
   REVIEWS (API-driven)
   ============================================================ */
async function renderReviews() {
  const el = document.querySelector('[data-reviews]');
  if (!el) return;
  try {
    const { data } = await api.get('/reviews');
    if (!data.length) { el.innerHTML = ''; return; }
    el.innerHTML = data
      .slice(0, 6)
      .map(
        (r) => `
      <div class="review-card">
        <div class="stars">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</div>
        <blockquote>"${escapeHtml(r.reviewText)}"</blockquote>
        <figcaption><b>${escapeHtml(r.customerName)}</b></figcaption>
      </div>`
      )
      .join('');
  } catch {
    el.innerHTML = '';
  }
}

/* ============================================================
   FAQ (API-driven)
   ============================================================ */
async function renderFaqs() {
  const el = document.querySelector('[data-faqs]');
  if (!el) return;
  try {
    const { data } = await api.get('/faqs');
    if (!data.length) { el.innerHTML = '<p class="state-msg">FAQs coming soon.</p>'; return; }
    el.innerHTML = data
      .map(
        (f) => `
      <div class="faq-item" data-faq-item>
        <button class="faq-item__q" data-faq-toggle aria-expanded="false">
          <span>${escapeHtml(f.question)}</span>
          <span class="faq-item__icon">+</span>
        </button>
        <div class="faq-item__a"><p>${escapeHtml(f.answer)}</p></div>
      </div>`
      )
      .join('');
    el.querySelectorAll('[data-faq-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = btn.closest('[data-faq-item]');
        const wasOpen = item.classList.contains('is-open');
        el.querySelectorAll('[data-faq-item]').forEach((i) => i.classList.remove('is-open'));
        el.querySelectorAll('[data-faq-toggle]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
        if (!wasOpen) {
          item.classList.add('is-open');
          btn.setAttribute('aria-expanded', 'true');
        }
      });
    });
  } catch {
    el.innerHTML = '<p class="state-msg">FAQs temporarily unavailable.</p>';
  }
}

/* ============================================================
   GSAP ANIMATION SYSTEM
   ============================================================ */

/** Split text content into lines for line-by-line reveal */
function splitIntoLines(el) {
  if (!el || el.querySelector('.line')) return;
  const text = el.innerHTML;
  const wrapper = document.createElement('span');
  wrapper.className = 'split-lines';
  wrapper.innerHTML = text;
  el.innerHTML = '';
  el.appendChild(wrapper);
  wrapper.querySelectorAll('.line').forEach((l) => {
    const inner = document.createElement('span');
    inner.className = 'line-inner';
    inner.innerHTML = l.innerHTML;
    l.innerHTML = '';
    l.appendChild(inner);
  });
}

/** Run entrance animations: hero headline reveal, story crossfade, scroll reveals */
function runEntrance() {
  if (!hasGSAP || !allowMotion) return;
  gsap.registerPlugin(ScrollTrigger);

  const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

  document.querySelectorAll('.split-lines').forEach(splitIntoLines);

  const heroLines = document.querySelectorAll('.hero .split-lines .line-inner');
  if (heroLines.length) {
    tl.to(heroLines, { y: 0, duration: 1, stagger: 0.12, ease: 'power4.out' }, 0.2);
  }

  tl.to('.hero .reveal', { opacity: 1, y: 0, duration: 0.8, stagger: 0.1 }, 0.4);

  tl.to('.bs-head .reveal', { opacity: 1, y: 0, duration: 0.7, stagger: 0.08 }, 0.8);

  document.querySelectorAll('.section .reveal, .section .split-lines').forEach((el) => {
    if (el.closest('.hero') || el.closest('.bs-head')) return;
    ScrollTrigger.create({
      trigger: el,
      start: 'top 85%',
      once: true,
      onEnter: () => {
        if (el.classList.contains('split-lines')) {
          splitIntoLines(el);
          const inners = el.querySelectorAll('.line-inner');
          if (inners.length) {
            gsap.set(inners, { y: '120%' });
            gsap.to(inners, { y: '0%', duration: 0.9, stagger: 0.1, ease: 'power3.out' });
          }
        } else {
          gsap.to(el, { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out' });
        }
      }
    });
  });
}

/** Brand story: pinned crossfade — same offset-text pattern as the hero,
 *  plus a slow image zoom, so panels never overlap while readable. */
function initBrandStory() {
  if (!hasGSAP || !allowMotion) return;
  if (window.innerWidth < 901) return;

  const stack = document.getElementById('bsStack');
  if (!stack) return;
  const panels = Array.from(stack.querySelectorAll('.bs-panel'));
  if (panels.length < 2) return;

  const HOLD = 1.2;
  const TRANS = 0.65;
  const STEP = HOLD + TRANS;

  const parts = panels.map((panel) => ({
    panel,
    media: panel.querySelector('.bs-media img'),
    texts: Array.from(panel.querySelectorAll('.bs-kicker, h3, p, .btn')),
  }));

  parts.forEach(({ panel, media, texts }, i) => {
    const active = i === 0;
    gsap.set(panel, { opacity: active ? 1 : 0, zIndex: active ? 1 : 0, pointerEvents: active ? 'auto' : 'none' });
    if (media) gsap.set(media, { scale: 1.08 });
    gsap.set(texts, { opacity: active ? 1 : 0, y: active ? 0 : 16 });
  });

  const rail = document.getElementById('bsRail');
  if (rail) {
    rail.innerHTML = panels.map((_, i) =>
      `<button data-bs-nav="${i}" ${i === 0 ? 'class="active"' : ''}><span class="stub"></span>${String(i + 1).padStart(2, '0')}</button>`
    ).join('');
  }

  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: stack,
      start: 'top top',
      end: `+=${panels.length * 100}%`,
      pin: true,
      scrub: 0.45,
      anticipatePin: 1,
      onUpdate: (self) => {
        if (!rail) return;
        const idx = Math.round(self.progress * (panels.length - 1));
        rail.querySelectorAll('button').forEach((btn, i) => {
          btn.classList.toggle('active', i === idx);
        });
      }
    }
  });

  // now that the ScrollTrigger exists, wire the rail buttons to it directly
  const st = tl.scrollTrigger;
  if (rail && st) {
    rail.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.bsNav, 10);
        const target = st.start + (idx / (panels.length - 1)) * (st.end - st.start);
        gsap.to(window, { scrollTo: target, duration: 0.8, ease: 'power2.inOut' });
      });
    });
  }

  // continuous slow zoom on each panel's image while it's on stage
  parts.forEach(({ media }, i) => {
    if (!media) return;
    const start = i === 0 ? 0 : HOLD + (i - 1) * STEP;
    const dur = i === 0 ? HOLD : STEP;
    tl.to(media, { scale: 1, duration: dur, ease: 'none' }, start);
  });

  // sequential, non-overlapping crossfades between panels
  for (let i = 0; i < parts.length - 1; i++) {
    const out = parts[i];
    const inn = parts[i + 1];
    const t0 = HOLD + i * STEP;

    tl.to(out.texts, { opacity: 0, y: -14, duration: TRANS * 0.5, ease: 'power2.in', stagger: 0.02 }, t0);
    tl.to(out.panel, { opacity: 0, duration: TRANS, ease: 'power1.inOut' }, t0);

    tl.set(inn.panel, { zIndex: 1 }, t0);
    tl.set(out.panel, { zIndex: 0, pointerEvents: 'none' }, t0 + TRANS - 0.01);
    tl.set(inn.panel, { pointerEvents: 'auto' }, t0 + TRANS - 0.01);
    tl.to(inn.panel, { opacity: 1, duration: TRANS, ease: 'power1.inOut' }, t0);

    tl.fromTo(inn.texts,
      { opacity: 0, y: 16 },
      { opacity: 1, y: 0, duration: TRANS * 0.6, ease: 'power2.out', stagger: 0.035 },
      t0 + TRANS * 0.35
    );
  }
}

/** Scroll watchdog: force-reveal items stuck hidden */
function initScrollWatchdog() {
  const seen = new WeakMap();
  function tick() {
    document.querySelectorAll('.reveal, .split-lines').forEach((el) => {
      if (el.closest('.hero') || el.closest('.bs-panel')) return;
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight && rect.bottom > 0) {
        if (!seen.has(el)) { seen.set(el, Date.now()); return; }
        if (Date.now() - seen.get(el) > 600) {
          el.style.opacity = '1';
          el.style.transform = 'none';
          el.style.filter = 'none';
          seen.delete(el);
        }
      }
    });
  }
  setInterval(tick, 1200);
}

/* ============================================================
   INIT
   ============================================================ */
async function init() {
  setFooterYear();
  initNav();
  await hydrateFooterAndSettings();
  await Promise.all([renderServicesPreview(), renderBranchesPreview(), renderGalleryPreview(), renderReviews(), renderFaqs()]);

  try {
    runEntrance();
    initBrandStory();
  } catch (e) {
    console.warn('Animation init failed, falling back:', e);
    document.querySelectorAll('.reveal').forEach((el) => { el.style.opacity = '1'; el.style.transform = 'none'; el.style.filter = 'none'; });
    document.querySelectorAll('.split-lines .line-inner').forEach((el) => { el.style.transform = 'none'; });
    document.querySelectorAll('.bs-panel').forEach((el) => { el.style.opacity = '1'; el.style.transform = 'none'; });
  }

  initScrollWatchdog();
}

document.addEventListener('DOMContentLoaded', init);

export { getSettings, dayName };
