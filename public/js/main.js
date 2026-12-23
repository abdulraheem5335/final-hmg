import { api } from './api.js';
import { formatPrice, friendlyTime, dayName, escapeHtml } from './format.js';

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
    const setOpen = (isOpen) => {
      document.documentElement.classList.toggle('drawer-open', isOpen);
      burger.setAttribute('aria-expanded', String(isOpen));
      burger.setAttribute('aria-label', isOpen ? 'Close menu' : 'Open menu');
      // Keep keyboard and screen reader users out of the page behind the menu.
      document.querySelectorAll('main, footer').forEach((el) => { el.inert = isOpen; });
    };
    burger.addEventListener('click', () => setOpen(burger.getAttribute('aria-expanded') !== 'true'));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && burger.getAttribute('aria-expanded') === 'true') {
        setOpen(false);
        burger.focus();
      }
    });
    drawer.querySelectorAll('a[data-drawer-link], a[href^="book"]').forEach((a) =>
      a.addEventListener('click', () => setOpen(false))
    );
  }
}

/* ============================================================
   SETTINGS (cached)
   ============================================================ */
// Default from .env.example. It is not HMG's number, so never link to it.
const PLACEHOLDER_WHATSAPP = '923000000000';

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
  // Contact links start hidden and appear only once the admin has set a value,
  // so visitors never get a dead link.
  const showLink = (selector, href, text) => {
    document.querySelectorAll(selector).forEach((el) => {
      el.href = href;
      if (text) el.textContent = text;
      el.hidden = false;
    });
  };
  const whatsapp = (settings.whatsapp || '').replace(/[^\d]/g, '');
  if (whatsapp && whatsapp !== PLACEHOLDER_WHATSAPP) showLink('[data-settings-whatsapp-link]', `https://wa.me/${whatsapp}`);
  if (settings.phone) {
    document.querySelectorAll('[data-settings-phone]').forEach((el) => { el.textContent = settings.phone; });
    showLink('[data-settings-phone-link]', `tel:${settings.phone}`);
  }
  if (settings.email) showLink('[data-settings-email]', `mailto:${settings.email}`, settings.email);
  if (settings.instagram) showLink('[data-settings-instagram]', settings.instagram);
  document.querySelectorAll('[data-hero-headline]').forEach((el) => {
    if (settings.content?.hero?.headline) el.textContent = settings.content.hero.headline;
  });
  document.querySelectorAll('[data-hero-description]').forEach((el) => {
    if (settings.content?.hero?.description) el.textContent = settings.content.hero.description;
  });
  // Button labels set in the admin (Settings, Hero).
  const heroLabels = { '[data-hero-cta-primary]': settings.content?.hero?.ctaPrimaryLabel, '[data-hero-cta-secondary]': settings.content?.hero?.ctaSecondaryLabel };
  Object.entries(heroLabels).forEach(([selector, label]) => {
    if (label) document.querySelectorAll(selector).forEach((el) => { el.textContent = label; });
  });
  return settings;
}

/* ============================================================
   SHARED LISTS (home, services, branches and gallery pages)
   ============================================================ */
const SERVICE_CATEGORIES = ['Hair', 'Beard', 'Shave', 'Skin', 'Packages'];

/** "HMG by Salman — City Branch" -> "City Branch" */
export function shortBranchName(name) {
  return name.split('—').pop().trim();
}

/** Orders services by category, then by the sort order set in the admin. */
export function groupServices(services) {
  const extra = services.map((s) => s.category).filter((c) => !SERVICE_CATEGORIES.includes(c));
  return [...SERVICE_CATEGORIES, ...new Set(extra)]
    .map((category) => ({
      category,
      items: services.filter((s) => s.category === category).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    }))
    .filter((g) => g.items.length);
}

/** Price list grouped by category. `level` is the heading level of a group. */
export function serviceListHtml(groups, currency, level = 3) {
  return groups
    .map((g) => `
      <div class="group">
        <h${level} class="group-name">${escapeHtml(g.category)}</h${level}>
        <ul>${g.items.map((s) => `
          <li class="service${s.image ? ' service--photo' : ''}">
            ${s.image ? `<img class="service-photo" src="${escapeHtml(s.image)}" alt="" width="112" height="84" loading="lazy" />` : ''}
            <div class="service-text">
              <h${level + 1} class="service-name">${escapeHtml(s.name)}</h${level + 1}>
              ${s.description ? `<p class="service-desc">${escapeHtml(s.description)}</p>` : ''}
            </div>
            <span class="service-time">${s.duration} min</span>
            <span class="service-price">${formatPrice(s.price, currency)}</span>
            <a class="btn btn--line btn--sm" href="book.html?service=${encodeURIComponent(s._id)}" aria-label="Book ${escapeHtml(s.name)}">Book</a>
          </li>`).join('')}
        </ul>
      </div>`)
    .join('');
}

export function branchTodayText(b) {
  if (!b.today) return '';
  return b.today.isClosed ? 'Closed today' : `Open today, ${friendlyTime(b.today.open)} – ${friendlyTime(b.today.close)}`;
}

export function branchActionsHtml(b) {
  const name = escapeHtml(shortBranchName(b.name));
  return `
    ${b.googleMapsUrl ? `<a class="btn btn--line btn--sm act-dir" href="${escapeHtml(b.googleMapsUrl)}" target="_blank" rel="noopener" aria-label="Directions to ${name}">Directions</a>` : ''}
    ${b.phone ? `<a class="btn btn--line btn--sm act-call" href="tel:${escapeHtml(b.phone)}" aria-label="Call ${name}">Call</a>` : ''}
    <a class="btn btn--ink btn--sm act-book" href="book.html?branch=${encodeURIComponent(b._id)}" aria-label="Book Here, ${name}">Book Here</a>`;
}

export function shotHtml(img) {
  return `
    <figure class="shot">
      <img src="${escapeHtml(img.imageUrl)}" alt="${escapeHtml(img.altText)}" width="800" height="800" loading="lazy" />
      <figcaption>${escapeHtml(img.category)}</figcaption>
    </figure>`;
}

/** Category buttons in the ink bar. Calls onChange with "All" or a
 *  category, once at the start and again on every choice. */
export function initFilter(el, categories, onChange) {
  // The choice is kept in the address (?type=Beard), so it can be shared and
  // is still there after a refresh or the Back button.
  const params = new URLSearchParams(window.location.search);
  const active = categories.includes(params.get('type')) ? params.get('type') : 'All';
  el.innerHTML = ['All', ...categories]
    .map((c) => `<button type="button" class="bar-item" aria-pressed="${c === active}" data-category="${escapeHtml(c)}">${escapeHtml(c)}</button>`)
    .join('');
  const list = document.querySelector('[data-list]');
  el.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-category]');
    if (!btn) return;
    el.querySelectorAll('[data-category]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    const { category } = btn.dataset;
    if (category === 'All') params.delete('type');
    else params.set('type', category);
    window.history.replaceState(null, '', `${window.location.pathname}${params.size ? `?${params}` : ''}`);
    onChange(category);
    // A shorter list can leave the visitor below its start, so bring it back.
    if (list && list.getBoundingClientRect().top < 0) list.scrollIntoView({ block: 'start' });
  });
  onChange(active);
}

/* ============================================================
   INIT
   ============================================================ */
async function init() {
  setFooterYear();
  initNav();
  await hydrateFooterAndSettings();
}

document.addEventListener('DOMContentLoaded', init);

export { getSettings, dayName, PLACEHOLDER_WHATSAPP };
