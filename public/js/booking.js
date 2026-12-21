import { api, ApiRequestError } from './api.js';
import { getSettings, shortBranchName, branchTodayText, PLACEHOLDER_WHATSAPP } from './main.js';
import { formatPrice, friendlyTime, friendlyDate, todayDateString, addDaysToDateString, escapeHtml } from './format.js';

const PK_PHONE_RE = /^(\+92|0)3\d{9}$/;
const TOTAL_STEPS = 6;

const state = {
  step: 1,
  branches: [],
  services: [],
  settings: null,
  branchId: null,
  selectedServiceIds: new Set(),
  date: null,
  startTime: null,
  customer: { name: '', phone: '', email: '' },
  notes: '',
  availability: null,
  submitting: false,
};

const els = {};

function qs(sel) { return document.querySelector(sel); }
function qsa(sel) { return Array.from(document.querySelectorAll(sel)); }

function cacheEls() {
  els.wizard = qs('[data-wizard]');
  els.stepper = qs('[data-stepper]');
  els.stepActions = qs('[data-step-actions]');
  els.successScreen = qs('[data-success-screen]');
  els.errorBanner = qs('[data-error-banner]');
  els.errorMessage = qs('[data-error-message]');
  els.retryBtn = qs('[data-retry-btn]');

  els.lookupToggle = qs('[data-lookup-toggle]');
  els.lookupPanel = qs('[data-lookup-panel]');
  els.lookupNumber = qs('#lookup-number');
  els.lookupPhone = qs('#lookup-phone');
  els.lookupSubmit = qs('[data-lookup-submit]');
  els.lookupError = qs('[data-lookup-error]');
  els.lookupResult = qs('[data-lookup-result]');

  els.branchList = qs('[data-branch-list]');
  els.serviceGroups = qs('[data-service-groups]');
  els.dateInput = qs('[data-date-input]');
  els.dateNote = qs('[data-date-note]');
  els.slotGroups = qs('[data-slot-groups]');
  els.slotNote = qs('[data-slot-note]');

  els.custName = qs('#cust-name');
  els.custPhone = qs('#cust-phone');
  els.custEmail = qs('#cust-email');
  els.custNotes = qs('#cust-notes');

  els.summary = qs('[data-summary]');

  els.reviewBranch = qs('[data-review-branch]');
  els.reviewServices = qs('[data-review-services]');
  els.reviewDatetime = qs('[data-review-datetime]');
  els.reviewCustomer = qs('[data-review-customer]');
  els.reviewTotal = qs('[data-review-total]');

  els.backBtn = qs('[data-back]');
  els.nextBtn = qs('[data-next]');

  els.successNumber = qs('[data-success-number]');
  els.successMeta = qs('[data-success-meta]');
  els.whatsappCta = qs('[data-whatsapp-cta]');
  els.bookAnother = qs('[data-book-another]');
}

// --- derived helpers -----------------------------------------------------
function selectedServices() {
  return state.services.filter((s) => state.selectedServiceIds.has(s._id));
}
function totalDuration() { return selectedServices().reduce((sum, s) => sum + s.duration, 0); }
function totalPrice() { return selectedServices().reduce((sum, s) => sum + s.price, 0); }
function selectedBranch() { return state.branches.find((b) => b._id === state.branchId) || null; }

// --- rendering -------------------------------------------------------
function renderStepper() {
  qsa('[data-step-index]').forEach((el) => {
    const idx = Number(el.dataset.stepIndex);
    el.classList.toggle('is-active', idx === state.step);
    el.classList.toggle('is-done', idx < state.step);
    if (idx === state.step) el.setAttribute('aria-current', 'step');
    else el.removeAttribute('aria-current');
  });
}

/** `moved` is false on page load, so the page opens at the top as usual. */
function renderStepPanels(moved) {
  qsa('[data-step-panel]').forEach((el) => {
    el.classList.toggle('is-active', Number(el.dataset.stepPanel) === state.step);
  });
  els.backBtn.style.visibility = state.step === 1 ? 'hidden' : 'visible';
  els.nextBtn.textContent = state.step === TOTAL_STEPS ? 'Confirm Appointment' : 'Continue';
  if (!moved) return;
  els.wizard.scrollIntoView({ block: 'start' });
  qs('.step-panel.is-active h2')?.focus({ preventScroll: true });
}

function renderBranchList() {
  if (!els.branchList) return;
  els.branchList.innerHTML = state.branches
    .map((b) => {
      return `
      <label class="option-card ${b._id === state.branchId ? 'is-selected' : ''}">
        <input type="radio" name="branch" value="${b._id}" ${b._id === state.branchId ? 'checked' : ''} />
        <div class="option-card__body">
          <div class="option-card__title">${escapeHtml(shortBranchName(b.name))}</div>
          <div class="option-card__sub">${escapeHtml(b.address)}</div>
          <div class="option-card__sub">${branchTodayText(b)}</div>
        </div>
      </label>`;
    })
    .join('');

  els.branchList.querySelectorAll('input[name="branch"]').forEach((input) => {
    input.addEventListener('change', () => {
      state.branchId = input.value;
      state.date = null;
      state.startTime = null;
      els.branchList.querySelectorAll('.option-card').forEach((c) => c.classList.toggle('is-selected', c.contains(input)));
      renderSummary();
    });
  });
}

const CATEGORY_ORDER = ['Hair', 'Beard', 'Shave', 'Skin', 'Packages'];

function renderServiceGroups() {
  if (!els.serviceGroups) return;
  const settings = state.settings;
  const categories = CATEGORY_ORDER.filter((c) => state.services.some((s) => s.category === c));

  els.serviceGroups.innerHTML = categories
    .map((cat) => {
      const items = state.services.filter((s) => s.category === cat);
      return `
      <div class="service-category-group">
        <h3>${cat}</h3>
        <div class="option-list">
          ${items
            .map(
              (s) => `
            <label class="option-card ${state.selectedServiceIds.has(s._id) ? 'is-selected' : ''}">
              <input type="checkbox" name="service" value="${s._id}" ${state.selectedServiceIds.has(s._id) ? 'checked' : ''} />
              <div class="option-card__body">
                <div class="option-card__title">${escapeHtml(s.name)}</div>
                ${s.description ? `<div class="option-card__sub">${escapeHtml(s.description)}</div>` : ''}
                <div class="option-card__sub">${s.duration} min</div>
              </div>
              <div class="option-card__price">${formatPrice(s.price, settings.currency)}</div>
            </label>`
            )
            .join('')}
        </div>
      </div>`;
    })
    .join('');

  els.serviceGroups.querySelectorAll('input[name="service"]').forEach((input) => {
    input.addEventListener('change', () => {
      if (input.checked) state.selectedServiceIds.add(input.value);
      else state.selectedServiceIds.delete(input.value);
      state.startTime = null;
      input.closest('.option-card').classList.toggle('is-selected', input.checked);
      renderSummary();
    });
  });
}

function renderDateStep() {
  if (!els.dateInput) return;
  const min = todayDateString();
  const max = addDaysToDateString(min, state.settings?.bookingRules?.maxAdvanceDays ?? 30);
  els.dateInput.min = min;
  els.dateInput.max = max;
  if (state.date) els.dateInput.value = state.date;

  els.dateInput.onchange = () => {
    state.date = els.dateInput.value;
    state.startTime = null;
    checkBranchClosedNote();
    renderSummary();
  };
  checkBranchClosedNote();
}

function checkBranchClosedNote() {
  if (!els.dateNote) return;
  const branch = selectedBranch();
  if (!branch || !state.date) { els.dateNote.textContent = ''; return; }
  const [y, m, d] = state.date.split('-').map(Number);
  const dayIdx = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const hours = branch.openingHours.find((h) => h.day === dayIdx);
  if (hours && hours.isClosed) {
    els.dateNote.textContent = `${branch.name} is closed on this day. Please choose another date.`;
    els.dateNote.classList.add('badge-error');
  } else {
    els.dateNote.textContent = '';
    els.dateNote.classList.remove('badge-error');
  }
}

async function loadAvailabilityAndRenderSlots() {
  if (!els.slotGroups) return;
  const branch = selectedBranch();
  const services = selectedServices();
  if (!branch || !services.length || !state.date) {
    els.slotGroups.innerHTML = '';
    return;
  }

  els.slotGroups.innerHTML = '<p class="state-msg">Checking available times…</p>';
  els.slotNote.textContent = '';

  try {
    const { data } = await api.get('/availability', {
      branch: branch._id,
      date: state.date,
      services: services.map((s) => s._id).join(','),
    });
    state.availability = data;

    if (data.isClosed) {
      els.slotGroups.innerHTML = '';
      els.slotNote.textContent = `${branch.name} is closed on ${friendlyDate(state.date)}. Please choose a different date.`;
      els.slotNote.classList.add('badge-error');
      return;
    }

    const groups = [
      ['Morning', data.slots.morning],
      ['Afternoon', data.slots.afternoon],
      ['Evening', data.slots.evening],
    ].filter(([, arr]) => arr.length);

    if (!groups.some(([, arr]) => arr.some((s) => s.available))) {
      els.slotGroups.innerHTML = '';
      els.slotNote.textContent = 'Every slot on this date is fully booked. Please try another date.';
      els.slotNote.classList.add('badge-error');
      return;
    }

    els.slotNote.classList.remove('badge-error');
    els.slotNote.textContent = '';
    els.slotGroups.innerHTML = groups
      .map(
        ([label, slots]) => `
      <div class="slot-group">
        <h3>${label}</h3>
        <div class="slot-grid">
          ${slots
            .map(
              (s) => `<button type="button" class="slot-btn ${s.time === state.startTime ? 'is-selected' : ''}" aria-pressed="${s.time === state.startTime}" data-time="${s.time}" ${s.available ? '' : 'disabled'}>${friendlyTime(s.time)}</button>`
            )
            .join('')}
        </div>
      </div>`
      )
      .join('');

    els.slotGroups.querySelectorAll('.slot-btn:not(:disabled)').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.startTime = btn.dataset.time;
        els.slotGroups.querySelectorAll('.slot-btn').forEach((b) => {
          b.classList.toggle('is-selected', b === btn);
          b.setAttribute('aria-pressed', String(b === btn));
        });
        els.slotNote.textContent = '';
        renderSummary();
      });
    });
  } catch (err) {
    els.slotGroups.innerHTML = '';
    els.slotNote.textContent = err instanceof ApiRequestError ? err.message : 'We could not load availability. Please try again.';
    els.slotNote.classList.add('badge-error');
  }
}

function renderSummary() {
  if (!els.summary) return;
  const branch = selectedBranch();
  const services = selectedServices();

  if (!branch && !services.length) {
    els.summary.innerHTML = `<h2 class="summary-card__label">Your Appointment</h2><p class="summary-card__empty">Choose a branch and services to see your summary here.</p>`;
    return;
  }

  const rows = [];
  if (branch) rows.push(`<div class="summary-row"><dt>Branch</dt><dd>${escapeHtml(shortBranchName(branch.name))}</dd></div>`);
  services.forEach((s) => rows.push(`<div class="summary-row"><dt>${escapeHtml(s.name)}</dt><dd>${formatPrice(s.price, state.settings.currency)}</dd></div>`));
  if (state.date) rows.push(`<div class="summary-row"><dt>Date</dt><dd>${friendlyDate(state.date)}</dd></div>`);
  if (state.startTime) rows.push(`<div class="summary-row"><dt>Time</dt><dd>${friendlyTime(state.startTime)}</dd></div>`);
  if (services.length) rows.push(`<div class="summary-row"><dt>Duration</dt><dd>${totalDuration()} min</dd></div>`);

  els.summary.innerHTML = `
    <h2 class="summary-card__label">Your Appointment</h2>
    <dl>${rows.join('')}</dl>
    ${services.length ? `<div class="summary-total"><span>Total</span><span>${formatPrice(totalPrice(), state.settings.currency)}</span></div>` : ''}
  `;
}

function renderReview() {
  const branch = selectedBranch();
  const services = selectedServices();
  if (els.reviewBranch) els.reviewBranch.textContent = branch ? branch.name : '';
  if (els.reviewServices) {
    els.reviewServices.innerHTML = services
      .map((s) => `<div class="summary-row"><dt>${escapeHtml(s.name)}</dt><dd>${formatPrice(s.price, state.settings.currency)}</dd></div>`)
      .join('');
  }
  if (els.reviewDatetime) {
    els.reviewDatetime.textContent = state.date && state.startTime ? `${friendlyDate(state.date)} · ${friendlyTime(state.startTime)}` : '';
  }
  if (els.reviewCustomer) {
    els.reviewCustomer.innerHTML = `${escapeHtml(state.customer.name)}<br>${escapeHtml(state.customer.phone)}${state.customer.email ? `<br>${escapeHtml(state.customer.email)}` : ''}`;
  }
  if (els.reviewTotal) {
    els.reviewTotal.textContent = `${formatPrice(totalPrice(), state.settings.currency)} · ${totalDuration()} min`;
  }
}

// --- validation --------------------------------------------------------
function setFieldError(fieldEl, message) {
  const group = fieldEl.closest('.form-group');
  if (!group) return;
  const errEl = group.querySelector('.form-error');
  if (message) {
    group.classList.add('has-error');
    fieldEl.setAttribute('aria-invalid', 'true');
    if (errEl) errEl.textContent = message;
  } else {
    group.classList.remove('has-error');
    fieldEl.removeAttribute('aria-invalid');
    if (errEl) errEl.textContent = '';
  }
}

function validateStep(step) {
  if (step === 1) {
    if (!state.branchId) { showInlineNote(els.branchList, 'Please select a branch to continue.'); return false; }
    return true;
  }
  if (step === 2) {
    if (!state.selectedServiceIds.size) { showInlineNote(els.serviceGroups, 'Please select at least one service.'); return false; }
    return true;
  }
  if (step === 3) {
    if (!state.date) { showInlineNote(els.dateInput, 'Please choose a date.'); return false; }
    const branch = selectedBranch();
    const [y, m, d] = state.date.split('-').map(Number);
    const dayIdx = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const hours = branch?.openingHours.find((h) => h.day === dayIdx);
    if (hours && hours.isClosed) return false;
    return true;
  }
  if (step === 4) {
    if (!state.startTime) { els.slotNote.textContent = 'Please select a time to continue.'; els.slotNote.classList.add('badge-error'); return false; }
    return true;
  }
  if (step === 5) {
    state.customer.name = els.custName.value.trim();
    state.customer.phone = els.custPhone.value.trim();
    state.customer.email = els.custEmail.value.trim();
    state.notes = els.custNotes.value.trim();

    let ok = true;
    if (state.customer.name.length < 2) { setFieldError(els.custName, 'Enter your full name.'); ok = false; } else setFieldError(els.custName, null);
    if (!PK_PHONE_RE.test(state.customer.phone)) { setFieldError(els.custPhone, 'Enter a valid Pakistani mobile number, e.g. 03001234567.'); ok = false; } else setFieldError(els.custPhone, null);
    if (state.customer.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(state.customer.email)) { setFieldError(els.custEmail, 'Enter a valid email address.'); ok = false; } else setFieldError(els.custEmail, null);
    if (!ok) qs('.has-error input')?.focus();
    return ok;
  }
  return true;
}

function showInlineNote(container, message) {
  if (!container) return;
  let note = container.parentElement.querySelector('.inline-note');
  if (!note) {
    note = document.createElement('p');
    note.className = 'inline-note badge-error';
    note.setAttribute('role', 'alert');
    container.parentElement.insertBefore(note, container);
  }
  note.textContent = message;
  // The note stays until the visitor makes a choice.
  container.addEventListener('change', () => note.remove(), { once: true });
}

// --- navigation --------------------------------------------------------
async function goToStep(step, { moved = true } = {}) {
  state.step = step;
  renderStepper();
  renderStepPanels(moved);
  if (step === 4) await loadAvailabilityAndRenderSlots();
  if (step === 6) renderReview();
}

async function handleNext() {
  if (state.submitting) return;
  if (!validateStep(state.step)) return;

  if (state.step < TOTAL_STEPS) {
    await goToStep(state.step + 1);
    return;
  }
  await submitBooking();
}

function handleBack() {
  if (state.step > 1) goToStep(state.step - 1);
}

// --- submission --------------------------------------------------------
function hideError() {
  if (els.errorBanner) els.errorBanner.style.display = 'none';
}
function showError(message) {
  if (!els.errorBanner) return;
  els.errorMessage.textContent = message;
  els.errorBanner.style.display = 'flex';
  els.errorBanner.scrollIntoView({ block: 'center' });
}

async function submitBooking() {
  hideError();
  state.submitting = true;
  els.nextBtn.disabled = true;
  els.nextBtn.innerHTML = '<span class="loading-spinner"></span> Confirming…';

  try {
    const { data } = await api.post('/bookings', {
      branch: state.branchId,
      services: Array.from(state.selectedServiceIds),
      date: state.date,
      startTime: state.startTime,
      customer: state.customer,
      notes: state.notes,
      source: 'website',
    });
    const branchName = selectedBranch()?.name || '';
    persistLastBooking(data, branchName);
    showSuccess(data, branchName);
  } catch (err) {
    if (err instanceof ApiRequestError && err.code === 'SLOT_CONFLICT') {
      state.startTime = null;
      renderSummary();
      await goToStep(4);
      showError("That time slot was just taken by another booking. We’ve refreshed the available times below — please choose another.");
      return;
    }
    showError(
      err instanceof ApiRequestError
        ? `We couldn’t complete your booking. ${err.message}`
        : "We couldn’t complete your booking. Please try again or call us."
    );
  } finally {
    state.submitting = false;
    els.nextBtn.disabled = false;
    els.nextBtn.textContent = state.step === TOTAL_STEPS ? 'Confirm Appointment' : 'Continue';
  }
}

// The success screen and the wizard/stepper/summary-card are siblings in
// the DOM (not nested), so each has to be hidden explicitly - hiding
// [data-wizard] alone leaves the stepper, Back/Confirm buttons and the
// summary sidebar visible behind the success screen.
function showSuccess(data, branchName) {
  hideError();
  els.wizard.style.display = 'none';
  if (els.stepper) els.stepper.style.display = 'none';
  if (els.stepActions) els.stepActions.style.display = 'none';
  if (els.summary) els.summary.style.display = 'none';
  els.successScreen.style.display = 'block';
  els.successNumber.textContent = data.booking.bookingNumber;
  els.successMeta.textContent = `${branchName || ''} · ${data.dateLabel} · ${friendlyTime(data.booking.startTime)}`;
  // The server builds this link with a stand-in number until a real one is set.
  if (data.whatsappLink && !data.whatsappLink.includes(PLACEHOLDER_WHATSAPP) && els.whatsappCta) {
    els.whatsappCta.href = data.whatsappLink;
    els.whatsappCta.style.display = 'inline-flex';
  } else if (els.whatsappCta) {
    els.whatsappCta.style.display = 'none';
  }
  els.successScreen.scrollIntoView({ block: 'start' });
  qs('[data-success-title]')?.focus({ preventScroll: true });
}

// --- persistence across refresh --------------------------------------
// sessionStorage survives a refresh but clears when the tab closes, which
// is exactly the lifetime we want here: "I just booked and accidentally
// hit refresh" restores instantly with no network call, while a closed
// tab / different device falls through to the server-backed lookup below.
const LAST_BOOKING_KEY = 'hmg_last_booking';
const LAST_BOOKING_MAX_AGE_MS = 30 * 60 * 1000; // 30 minutes

function persistLastBooking(data, branchName) {
  try {
    sessionStorage.setItem(LAST_BOOKING_KEY, JSON.stringify({ data, branchName, savedAt: Date.now() }));
  } catch {
    // Storage unavailable or full (private browsing, quota, etc.) - the
    // booking itself already succeeded server-side, so this is non-critical.
  }
}

function restoreLastBookingIfAny() {
  let saved;
  try {
    const raw = sessionStorage.getItem(LAST_BOOKING_KEY);
    if (!raw) return false;
    saved = JSON.parse(raw);
  } catch {
    return false;
  }
  if (!saved?.data?.booking || Date.now() - saved.savedAt > LAST_BOOKING_MAX_AGE_MS) {
    sessionStorage.removeItem(LAST_BOOKING_KEY);
    return false;
  }
  showSuccess(saved.data, saved.branchName);
  return true;
}

// --- lookup an existing booking (booking number + phone) ---------------
const STATUS_LABELS = {
  pending: 'Pending confirmation',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  no_show: 'No-show',
};

async function handleLookupSubmit() {
  if (!els.lookupNumber || !els.lookupPhone) return;
  const bookingNumber = els.lookupNumber.value.trim();
  const phone = els.lookupPhone.value.trim();

  els.lookupError.style.display = 'none';
  els.lookupResult.style.display = 'none';

  if (!bookingNumber || !PK_PHONE_RE.test(phone)) {
    els.lookupError.textContent = 'Enter your booking number and the mobile number used to book.';
    els.lookupError.style.display = 'block';
    return;
  }

  els.lookupSubmit.disabled = true;
  els.lookupSubmit.textContent = 'Searching…';
  try {
    const { data } = await api.post('/bookings/lookup', { bookingNumber, phone });
    renderLookupResult(data);
  } catch (err) {
    els.lookupError.textContent =
      err instanceof ApiRequestError ? err.message : "We couldn’t complete that lookup. Please try again.";
    els.lookupError.style.display = 'block';
  } finally {
    els.lookupSubmit.disabled = false;
    els.lookupSubmit.textContent = 'Find Booking';
  }
}

function renderLookupResult(data) {
  const b = data.booking;
  els.lookupResult.innerHTML = `
    <h3 class="summary-card__label">Booking ${escapeHtml(b.bookingNumber)}</h3>
    <dl>
    <div class="summary-row"><dt>Status</dt><dd>${escapeHtml(STATUS_LABELS[b.status] || b.status)}</dd></div>
    <div class="summary-row"><dt>Branch</dt><dd>${escapeHtml(b.branch?.name || '')}</dd></div>
    <div class="summary-row"><dt>Date &amp; Time</dt><dd>${friendlyDate(b.date)} · ${friendlyTime(b.startTime)}</dd></div>
    <div class="summary-row"><dt>Services</dt><dd>${b.services.map((s) => escapeHtml(s.name)).join(', ')}</dd></div>
    </dl>
    <div class="summary-total"><span>Total</span><span>${formatPrice(b.totalPrice, state.settings?.currency)}</span></div>
  `;
  els.lookupResult.style.display = 'block';
}

// --- bootstrap --------------------------------------------------------
async function init() {
  cacheEls();
  if (!els.wizard) return;

  els.nextBtn.addEventListener('click', handleNext);
  els.backBtn.addEventListener('click', handleBack);
  if (els.retryBtn) els.retryBtn.addEventListener('click', hideError);
  if (els.bookAnother) {
    els.bookAnother.addEventListener('click', () => {
      sessionStorage.removeItem(LAST_BOOKING_KEY);
      window.location.reload();
    });
  }
  if (els.lookupToggle) {
    els.lookupToggle.addEventListener('click', () => {
      const showing = els.lookupPanel.style.display !== 'none';
      els.lookupPanel.style.display = showing ? 'none' : 'block';
      els.lookupToggle.setAttribute('aria-expanded', String(!showing));
      if (!showing) els.lookupNumber.focus();
    });
  }
  if (els.lookupPanel) {
    els.lookupPanel.addEventListener('submit', (e) => {
      e.preventDefault();
      handleLookupSubmit();
    });
  }

  // Typed details are lost on leaving, so ask first. Not once the booking is made.
  window.addEventListener('beforeunload', (e) => {
    const booked = els.successScreen.style.display !== 'none';
    if (!booked && (els.custName.value.trim() || els.custPhone.value.trim())) e.preventDefault();
  });

  // If the user just booked and refreshed (or their browser restored the
  // tab), show the same success screen straight away instead of the
  // wizard - no network round-trip needed.
  if (restoreLastBookingIfAny()) return;

  try {
    const [branchesRes, servicesRes, settings] = await Promise.all([
      api.get('/branches'),
      api.get('/services'),
      getSettings(),
    ]);
    state.branches = branchesRes.data;
    state.services = servicesRes.data;
    state.settings = settings;
  } catch {
    els.wizard.innerHTML = '<p class="state-msg">We couldn\u2019t load booking details right now. Please refresh the page or call us.</p>';
    return;
  }

  // Deep-link preselection from services.html / branches.html, plus a date and
  // time when the visitor comes from the home page booking starter.
  const params = new URLSearchParams(window.location.search);
  const preBranch = params.get('branch');
  const preService = params.get('service');
  if (preBranch && state.branches.some((b) => b._id === preBranch)) state.branchId = preBranch;
  if (preService && state.services.some((s) => s._id === preService)) state.selectedServiceIds.add(preService);

  const preDate = params.get('date');
  const hasPreDate = Boolean(state.branchId && state.selectedServiceIds.size && /^\d{4}-\d{2}-\d{2}$/.test(preDate || '') && preDate >= todayDateString());
  if (hasPreDate) {
    state.date = preDate;
    state.startTime = params.get('time') || null;
  }

  renderBranchList();
  renderServiceGroups();
  renderDateStep();
  renderSummary();

  if (!hasPreDate) {
    await goToStep(state.branchId ? 2 : 1, { moved: false });
    return;
  }
  await goToStep(4, { moved: false });
  // Drop the time if someone else has booked it since the home page loaded.
  if (state.startTime && !els.slotGroups.querySelector('.slot-btn.is-selected:not(:disabled)')) {
    state.startTime = null;
    renderSummary();
    if (!els.slotNote.textContent) els.slotNote.textContent = 'That time is no longer free. Please choose another.';
  }
}

document.addEventListener('DOMContentLoaded', init);
