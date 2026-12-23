// Home page only: the booking starter, the story leaflet and the API-driven
// sections. Shared pieces (nav, footer, settings) live in main.js.

import { api } from './api.js';
import { getSettings, shortBranchName, groupServices, serviceListHtml, branchTodayText, branchActionsHtml, shotHtml } from './main.js';
import { friendlyTime, friendlyDate, todayDateString, addDaysToDateString, escapeHtml, formatPrice } from './format.js';

// The seeded reviews are demo text, not real customers. Switch this on once
// real reviews have been added and approved in the admin.
const SHOW_REVIEWS = false;

const DAYS_SHOWN = 3;
const TIMES_SHOWN = 8;

const $ = (sel) => document.querySelector(sel);

/* Booking starter --------------------------------------------------------- */
function initStarter(branches, services) {
  const form = $('[data-starter]');
  const branchEl = $('[data-start-branch]');
  const serviceEl = $('[data-start-service]');
  const daysEl = $('[data-start-days]');
  const timesEl = $('[data-start-times]');
  const noteEl = $('[data-start-note]');
  const today = todayDateString();
  let requestId = 0;

  branchEl.innerHTML = branches.map((b) => `<option value="${b._id}">${escapeHtml(shortBranchName(b.name))}</option>`).join('');
  serviceEl.innerHTML = groupServices(services)
    .map((g) => `<optgroup label="${escapeHtml(g.category)}">${g.items
      .map((s) => `<option value="${s._id}">${escapeHtml(s.name)}, ${s.duration} min</option>`)
      .join('')}</optgroup>`)
    .join('');

  daysEl.innerHTML = Array.from({ length: DAYS_SHOWN }, (_, i) => {
    const date = addDaysToDateString(today, i);
    const label = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : friendlyDate(date).split(/[ ,]+/)[0];
    return `<label class="chip"><input type="radio" name="date" value="${date}" ${i === 0 ? 'checked' : ''} /><span>${label}</span></label>`;
  }).join('');

  /** Loads free times. On first load, moves on to tomorrow if today is over. */
  async function loadTimes({ skipEmptyToday = false } = {}) {
    const id = ++requestId;
    const day = daysEl.querySelector('input:checked');
    timesEl.innerHTML = '';
    noteEl.textContent = 'Checking free times…';
    try {
      const { data } = await api.get('/availability', { branch: branchEl.value, date: day.value, services: serviceEl.value });
      if (id !== requestId) return;
      const free = Object.values(data.slots).flat().filter((s) => s.available);

      if (!free.length) {
        if (skipEmptyToday && day.value === today) {
          daysEl.querySelectorAll('input')[1].checked = true;
          return loadTimes();
        }
        noteEl.textContent = data.isClosed ? 'This branch is closed that day. Try another day.' : 'No free times left that day. Try another day.';
        return;
      }
      timesEl.innerHTML = free
        .slice(0, TIMES_SHOWN)
        .map((s) => `<label class="chip"><input type="radio" name="time" value="${s.time}" /><span>${friendlyTime(s.time)}</span></label>`)
        .join('');
      const more = free.length - TIMES_SHOWN;
      noteEl.textContent = more > 0 ? `Pick a time, or continue to see ${more} more.` : 'Pick a time to continue.';
    } catch {
      if (id === requestId) noteEl.textContent = 'We couldn’t load free times. You can still continue booking.';
    }
  }

  branchEl.addEventListener('change', () => loadTimes());
  serviceEl.addEventListener('change', () => loadTimes());
  daysEl.addEventListener('change', () => loadTimes());
  form.addEventListener('submit', () => { requestId += 1; });
  return loadTimes({ skipEmptyToday: true });
}

function starterUnavailable() {
  $('[data-start-branch]').innerHTML = '<option value="">Choose on the next page</option>';
  $('[data-start-service]').innerHTML = '<option value="">Choose on the next page</option>';
  $('[data-start-note]').textContent = 'We couldn’t load free times. You can still continue booking.';
}

/* Story leaflet ----------------------------------------------------------- */
/** Slides the tabs to their new places while the opened part unfolds beside
 *  its tab. Starts from wherever things are on screen, so quick clicks are fine. */
function moveFolds(folds, opened, lefts) {
  const body = opened.querySelector('.fold-body');
  const timing = { duration: 300, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' };
  const stacked = window.matchMedia('(max-width: 900px), (prefers-reduced-motion: reduce)').matches;
  if (stacked) {
    body.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease' });
    return;
  }
  folds.forEach((f, i) => {
    const dx = lefts[i] - f.getBoundingClientRect().left;
    if (dx) f.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], timing);
  });
  body.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], timing);
}

function initFolds() {
  const folds = Array.from(document.querySelectorAll('.fold'));
  folds.forEach((fold) => {
    fold.querySelector('.fold-tab button').addEventListener('click', () => {
      if (fold.classList.contains('is-open')) return;
      const lefts = folds.map((f) => f.getBoundingClientRect().left);
      folds.forEach((f) => {
        const open = f === fold;
        f.getAnimations({ subtree: true }).forEach((a) => a.cancel());
        f.classList.toggle('is-open', open);
        f.querySelector('.fold-tab button').setAttribute('aria-expanded', String(open));
      });
      moveFolds(folds, fold, lefts);
      // Closing a tall fold above can push the opened one off screen on phones.
      if (fold.getBoundingClientRect().top < 0) fold.scrollIntoView({ block: 'start' });
    });
  });
}

/* API-driven sections ----------------------------------------------------- */
/** The ink band under the hero: facts worked out from the live branches and
 *  services, never typed in. Until they load the band keeps its height but
 *  stays blank; if they can't load, the service types in the HTML show. */
function renderBand(services, branches, currency) {
  const el = $('[data-band]');
  if (!el) return;
  const facts = [];
  if (branches?.length) facts.push(`${branches.length} ${branches.length === 1 ? 'branch' : 'branches'} in Sargodha`);
  if (services?.length) facts.push(`Services from ${formatPrice(Math.min(...services.map((s) => s.price)), currency)}`);
  const closes = (branches || []).filter((b) => b.today && !b.today.isClosed).map((b) => b.today.close).sort();
  if (closes.length) facts.push(`Open today until ${friendlyTime(closes.at(-1))}`);
  if (facts.length) {
    facts.push('Book online, no account needed');
    el.innerHTML = facts.map((f) => `<li>${escapeHtml(f)}</li>`).join('');
  }
  el.classList.add('is-ready');
}

function renderServices(services, currency) {
  const el = $('[data-services-preview]');
  if (!services.length) {
    el.innerHTML = '<p class="state-msg">Services will appear here shortly.</p>';
    return;
  }
  el.innerHTML = serviceListHtml(groupServices(services), currency);
}

function renderBranches(branches) {
  const el = $('[data-branches-preview]');
  if (!branches.length) {
    el.innerHTML = '<li class="state-msg">Branches will appear here shortly.</li>';
    return;
  }
  el.innerHTML = branches
    .map((b) => `
      <li class="branch">
        <div>
          <h3>${escapeHtml(shortBranchName(b.name))}</h3>
          <p class="branch-hours">${branchTodayText(b)}</p>
        </div>
        <p class="branch-addr">${escapeHtml(b.address)}</p>
        <div class="branch-actions">${branchActionsHtml(b)}</div>
      </li>`)
    .join('');
}

async function renderGallery() {
  const el = $('[data-gallery-preview]');
  try {
    const { data } = await api.get('/gallery');
    if (!data.length) {
      el.innerHTML = '<p class="state-msg">Gallery photos will appear here shortly.</p>';
      return;
    }
    el.innerHTML = data.slice(0, 5).map(shotHtml).join('');
  } catch {
    el.innerHTML = '<p class="state-msg">We couldn’t load the gallery right now.</p>';
  }
}

async function renderReviews() {
  if (!SHOW_REVIEWS) return;
  try {
    const { data } = await api.get('/reviews');
    if (!data.length) return;
    $('[data-reviews]').innerHTML = data
      .slice(0, 6)
      .map((r) => `
        <figure class="quote">
          <p>${r.rating} out of 5</p>
          <blockquote>“${escapeHtml(r.reviewText)}”</blockquote>
          <figcaption>${escapeHtml(r.customerName)}</figcaption>
        </figure>`)
      .join('');
    $('#reviews-section').hidden = false;
    document.querySelectorAll('[data-reviews-link]').forEach((a) => { a.hidden = false; });
  } catch {
    // Without reviews the section simply stays hidden.
  }
}

async function renderFaqs() {
  const el = $('[data-faqs]');
  try {
    const { data } = await api.get('/faqs');
    el.innerHTML = data.length
      ? data.map((f) => `<details class="faq"><summary>${escapeHtml(f.question)}</summary><p>${escapeHtml(f.answer)}</p></details>`).join('')
      : '<p class="state-msg">FAQs coming soon.</p>';
  } catch {
    el.innerHTML = '<p class="state-msg">FAQs temporarily unavailable.</p>';
  }
}

async function renderServicesAndBranches() {
  const [servicesRes, branchesRes, settings] = await Promise.all([
    api.get('/services').catch(() => null),
    api.get('/branches').catch(() => null),
    getSettings(),
  ]);

  if (servicesRes) renderServices(servicesRes.data, settings.currency);
  else $('[data-services-preview]').innerHTML = '<p class="state-msg">We couldn’t load services right now.</p>';

  if (branchesRes) renderBranches(branchesRes.data);
  else $('[data-branches-preview]').innerHTML = '<li class="state-msg">We couldn’t load branches right now.</li>';

  renderBand(servicesRes?.data, branchesRes?.data, settings.currency);

  if (servicesRes?.data.length && branchesRes?.data.length) await initStarter(branchesRes.data, servicesRes.data);
  else starterUnavailable();
}

document.addEventListener('DOMContentLoaded', () => {
  initFolds();
  renderServicesAndBranches();
  renderGallery();
  renderReviews();
  renderFaqs();
});
