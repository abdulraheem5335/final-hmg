import { api, ApiRequestError } from './api.js';
import { getSettings, shortBranchName, groupServices, branchTodayText, PLACEHOLDER_WHATSAPP } from './main.js';
import { formatPrice, friendlyTime, friendlyDate, todayDateString, addDaysToDateString, escapeHtml } from './format.js';

const PK_PHONE_RE = /^(\+92|0)3\d{9}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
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
  editing: false, // changing something from the review, so go straight back to it
};

const els = {};

function qs(sel) { return document.querySelector(sel); }
function qsa(sel) { return Array.from(document.querySelectorAll(sel)); }

function cacheEls() {
  els.shell = qs('.booking-shell');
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
  els.dateGrid = qs('[data-date-grid]');
  els.dateLead = qs('[data-date-lead]');
  els.dayLabel = qs('[data-day-label]');
  els.dayPrev = qs('[data-day-prev]');
  els.dayNext = qs('[data-day-next]');
  els.slotLead = qs('[data-slot-lead]');
  els.slotGroups = qs('[data-slot-groups]');
  els.slotNote = qs('[data-slot-note]');

  els.custName = qs('#cust-name');
  els.custPhone = qs('#cust-phone');
  els.custEmail = qs('#cust-email');
  els.custNotes = qs('#cust-notes');

  els.summary = qs('[data-summary]');
  els.barSummary = qs('[data-bar-summary]');

  els.reviewBranch = qs('[data-review-branch]');
  els.reviewServices = qs('[data-review-services]');
  els.reviewDatetime = qs('[data-review-datetime]');
  els.reviewCustomer = qs('[data-review-customer]');
  els.reviewTotal = qs('[data-review-total]');
  els.reviewPolicy = qs('[data-review-policy]');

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

function lastBookableDate() {
  return addDaysToDateString(todayDateString(), state.settings?.bookingRules?.maxAdvanceDays ?? 30);
}

function weekdayOf(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function isClosedOn(branch, dateStr) {
  const hours = branch?.openingHours.find((h) => h.day === weekdayOf(dateStr));
  return Boolean(hours && hours.isClosed);
}

/** "11:30 AM – 12:50 PM" for the chosen start time and services. */
function timeRangeText() {
  const [h, m] = state.startTime.split(':').map(Number);
  const end = h * 60 + m + totalDuration();
  return `${friendlyTime(state.startTime)} – ${friendlyTime(`${Math.floor(end / 60) % 24}:${end % 60}`)}`;
}

function countText() {
  const n = state.selectedServiceIds.size;
  return `${n} ${n === 1 ? 'service' : 'services'}, ${totalDuration()} min`;
}

function customerIsValid({ name, phone, email }) {
  return name.length >= 2 && PK_PHONE_RE.test(phone) && (!email || EMAIL_RE.test(email));
}

function isStepDone(step) {
  if (step === 1) return Boolean(state.branchId);
  if (step === 2) return state.selectedServiceIds.size > 0;
  if (step === 3) return Boolean(state.date) && !isClosedOn(selectedBranch(), state.date);
  if (step === 4) return Boolean(state.startTime);
  if (step === 5) return customerIsValid(state.customer);
  return false;
}

/** The furthest step that can be shown: the first unfinished one. */
function furthestStep() {
  return [1, 2, 3, 4, 5].find((n) => !isStepDone(n)) ?? TOTAL_STEPS;
}

// --- rendering -------------------------------------------------------
const NEXT_LABELS = {
  1: 'Next: Services',
  2: 'Next: Date',
  3: 'Next: Time',
  4: 'Next: Details',
  5: 'Review Booking',
  6: 'Confirm Appointment',
};

/** Everything that follows a choice: the summary, the steps that can be
 *  reached, and what the main button says it will do. */
function refresh() {
  const furthest = furthestStep();
  qsa('[data-step-index]').forEach((el) => {
    const idx = Number(el.dataset.stepIndex);
    const isActive = idx === state.step;
    el.classList.toggle('is-active', isActive);
    el.classList.toggle('is-done', !isActive && isStepDone(idx));
    const btn = el.querySelector('button');
    btn.disabled = isActive || idx > furthest;
    if (isActive) el.setAttribute('aria-current', 'step');
    else el.removeAttribute('aria-current');
  });
  if (!state.submitting) {
    const toReview = state.editing && state.step < 5 && furthest === TOTAL_STEPS;
    els.nextBtn.textContent = toReview ? 'Back to Review' : NEXT_LABELS[state.step];
  }
  els.barSummary.hidden = !state.selectedServiceIds.size || state.step === TOTAL_STEPS;
  if (state.selectedServiceIds.size) {
    els.barSummary.innerHTML = `<span>${countText()}</span><strong>${formatPrice(totalPrice(), state.settings.currency)}</strong>`;
  }
  renderSummary();
}

/** `moved` is false on page load, so the page opens at the top as usual. */
function renderStepPanels(moved) {
  qsa('[data-step-panel]').forEach((el) => {
    el.classList.toggle('is-active', Number(el.dataset.stepPanel) === state.step);
  });
  els.shell.classList.toggle('is-review', state.step === TOTAL_STEPS);
  els.backBtn.style.visibility = state.step === 1 ? 'hidden' : 'visible';
  if (!moved) return;
  els.wizard.scrollIntoView({ block: 'start' });
  qs('.step-panel.is-active h2')?.focus({ preventScroll: true });
}

function renderBranchList() {
  if (!els.branchList) return;
  els.branchList.innerHTML = state.branches
    .map((b) => `
      <label class="option-card option-card--branch ${b._id === state.branchId ? 'is-selected' : ''}">
        <input type="radio" name="branch" value="${b._id}" ${b._id === state.branchId ? 'checked' : ''} />
        <span class="option-card__title">${escapeHtml(shortBranchName(b.name))}</span>
        <span class="option-card__sub option-card__hours">${branchTodayText(b)}</span>
        <span class="option-card__sub option-card__addr">${escapeHtml(b.address)}</span>
      </label>`)
    .join('');

  els.branchList.addEventListener('change', (e) => {
    state.branchId = e.target.value;
    // Keep the day if the new branch is open then. Free times always differ.
    if (state.date && isClosedOn(selectedBranch(), state.date)) state.date = null;
    state.startTime = null;
    els.branchList.querySelectorAll('.option-card').forEach((c) => c.classList.toggle('is-selected', c.contains(e.target)));
    refresh();
  });
}

function renderServiceGroups() {
  if (!els.serviceGroups) return;
  els.serviceGroups.innerHTML = groupServices(state.services)
    .map(({ category, items }) => `
      <div class="pick-group" role="group" aria-label="${escapeHtml(category)}">
        <h3>${escapeHtml(category)}</h3>
        <div class="option-list">
          ${items
            .map((s) => `
            <label class="option-card option-card--service ${state.selectedServiceIds.has(s._id) ? 'is-selected' : ''}">
              <input type="checkbox" name="service" value="${s._id}" ${state.selectedServiceIds.has(s._id) ? 'checked' : ''} />
              <span class="option-card__title">${escapeHtml(s.name)}</span>
              ${s.description ? `<span class="option-card__sub">${escapeHtml(s.description)}</span>` : ''}
              <span class="option-card__time">${s.duration} min</span>
              <span class="option-card__price">${formatPrice(s.price, state.settings.currency)}</span>
            </label>`)
            .join('')}
        </div>
      </div>`)
    .join('');

  els.serviceGroups.addEventListener('change', ({ target }) => {
    if (target.checked) state.selectedServiceIds.add(target.value);
    else state.selectedServiceIds.delete(target.value);
    state.startTime = null;
    target.closest('.option-card').classList.toggle('is-selected', target.checked);
    refresh();
  });
}

/** One continuous calendar from this week to the last bookable day, so every
 *  possible day is visible without paging between months. */
function renderDateStep() {
  if (!els.dateGrid) return;
  const branch = selectedBranch();
  const first = todayDateString();
  const last = lastBookableDate();
  const monthName = (d, month = 'long') => new Intl.DateTimeFormat('en-GB', { month, timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
  els.dateLead.textContent = `You can book any open day up to ${friendlyDate(last)}.`;

  const blanks = (weekdayOf(first) + 6) % 7; // the week starts on Monday
  const cells = Array.from({ length: blanks }, () => '<span></span>');
  for (let d = first; d <= last; d = addDaysToDateString(d, 1)) {
    const closed = isClosedOn(branch, d);
    const day = Number(d.slice(8));
    const note = closed ? 'Closed' : d === first ? 'Today' : day === 1 ? monthName(d, 'short') : '';
    cells.push(`
      <label class="day ${closed ? 'is-closed' : ''}">
        <input type="radio" name="date" value="${d}" aria-label="${friendlyDate(d)}${closed ? ', closed' : ''}" ${d === state.date ? 'checked' : ''} ${closed ? 'disabled' : ''} />
        <span class="day-box"><span class="day-num">${day}</span><span class="day-note">${note}</span></span>
      </label>`);
  }
  const months = monthName(first) === monthName(last) ? monthName(first) : `${monthName(first)} to ${monthName(last)}`;
  els.dateGrid.innerHTML = `
    <p class="calendar-months">${months}</p>
    <div class="calendar" role="radiogroup" aria-label="Date">
      ${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<span class="calendar-head" aria-hidden="true">${d}</span>`).join('')}
      ${cells.join('')}
    </div>`;
}

function setDate(date) {
  state.date = date;
  state.startTime = null;
  refresh();
}

/** The nearest open day before or after the chosen one, or null. */
function nearbyOpenDay(direction) {
  const first = todayDateString();
  const last = lastBookableDate();
  let d = addDaysToDateString(state.date, direction);
  while (d >= first && d <= last) {
    if (!isClosedOn(selectedBranch(), d)) return d;
    d = addDaysToDateString(d, direction);
  }
  return null;
}

function renderDaySwitch() {
  els.dayLabel.textContent = state.date ? friendlyDate(state.date) : '';
  els.dayPrev.disabled = !state.date || !nearbyOpenDay(-1);
  els.dayNext.disabled = !state.date || !nearbyOpenDay(1);
}

async function switchDay(direction) {
  const day = nearbyOpenDay(direction);
  if (!day) return;
  setDate(day);
  await loadAvailabilityAndRenderSlots();
}

function showSlotNote(message, isError = true) {
  els.slotNote.textContent = message;
  els.slotNote.classList.toggle('badge-error', isError && Boolean(message));
}

let slotRequest = 0;
async function loadAvailabilityAndRenderSlots() {
  if (!els.slotGroups) return;
  const request = ++slotRequest;
  const branch = selectedBranch();
  const services = selectedServices();
  renderDaySwitch();
  showSlotNote('');
  if (!branch || !services.length || !state.date) {
    els.slotGroups.innerHTML = '';
    return;
  }
  els.slotLead.textContent = `${shortBranchName(branch.name)}. Your visit takes ${totalDuration()} min.`;
  els.slotGroups.innerHTML = '<p class="state-msg">Checking available times…</p>';

  try {
    const { data } = await api.get('/availability', {
      branch: branch._id,
      date: state.date,
      services: services.map((s) => s._id).join(','),
    });
    if (request !== slotRequest) return; // the visitor has moved to another day
    state.availability = data;

    // A part of the day with nothing free is left out, not shown struck through.
    const groups = data.isClosed
      ? []
      : [
          ['Morning', data.slots.morning],
          ['Afternoon', data.slots.afternoon],
          ['Evening', data.slots.evening],
        ].filter(([, slots]) => slots.some((s) => s.available));

    if (!groups.length) {
      els.slotGroups.innerHTML = '';
      showSlotNote(
        data.isClosed
          ? `${shortBranchName(branch.name)} is closed on ${friendlyDate(state.date)}. Please choose another day.`
          : `No times left on ${friendlyDate(state.date)}. Please choose another day.`
      );
      return;
    }

    els.slotGroups.innerHTML = groups
      .map(([label, slots]) => `
      <div class="slot-group" role="group" aria-label="${label}">
        <h3>${label}</h3>
        <div class="slot-grid">
          ${slots
            .map((s) => `<button type="button" class="slot-btn ${s.time === state.startTime ? 'is-selected' : ''}" aria-pressed="${s.time === state.startTime}" data-time="${s.time}" ${s.available ? '' : 'disabled'}>${friendlyTime(s.time)}</button>`)
            .join('')}
        </div>
      </div>`)
      .join('');
  } catch (err) {
    if (request !== slotRequest) return;
    els.slotGroups.innerHTML = '';
    showSlotNote(err instanceof ApiRequestError ? err.message : 'We could not load availability. Please try again.');
  }
}

function chooseSlot(btn) {
  state.startTime = btn.dataset.time;
  els.slotGroups.querySelectorAll('.slot-btn').forEach((b) => {
    b.classList.toggle('is-selected', b === btn);
    b.setAttribute('aria-pressed', String(b === btn));
  });
  showSlotNote('');
  refresh();
}

function renderSummary() {
  if (!els.summary) return;
  const branch = selectedBranch();
  const services = selectedServices();
  const row = (label, value) =>
    `<div class="summary-row"><dt>${label}</dt><dd${value ? '' : ' class="is-empty"'}>${value || 'Not chosen yet'}</dd></div>`;

  // Before any choice, one line says where to start instead of four blanks.
  if (!branch && !services.length && !state.date) {
    els.summary.innerHTML = `
      <h2 class="summary-card__label">Your Appointment</h2>
      <p class="summary-card__empty">Choose a branch to begin.</p>`;
    return;
  }

  els.summary.innerHTML = `
    <h2 class="summary-card__label">Your Appointment</h2>
    <dl>
      ${row('Branch', branch && escapeHtml(shortBranchName(branch.name)))}
      ${services.length ? services.map((s) => row(escapeHtml(s.name), formatPrice(s.price, state.settings.currency))).join('') : row('Services')}
      ${row('Date', state.date && friendlyDate(state.date))}
      ${row('Time', state.startTime && timeRangeText())}
    </dl>
    ${services.length ? `<div class="summary-total"><span>Total</span><span>${formatPrice(totalPrice(), state.settings.currency)}</span></div>` : ''}
  `;
}

function renderReview() {
  const branch = selectedBranch();
  els.reviewBranch.innerHTML = branch ? `<strong>${escapeHtml(shortBranchName(branch.name))}</strong><span>${escapeHtml(branch.address)}</span>` : '';
  els.reviewServices.innerHTML = selectedServices()
    .map((s) => `<span class="ticket-service"><strong>${escapeHtml(s.name)}</strong><span>${s.duration} min</span><span>${formatPrice(s.price, state.settings.currency)}</span></span>`)
    .join('');
  els.reviewDatetime.innerHTML = state.date && state.startTime ? `<span>${friendlyDate(state.date)}</span> <span>${timeRangeText()}</span>` : '';
  els.reviewCustomer.innerHTML = [state.customer.name, state.customer.phone, state.customer.email, state.notes]
    .filter(Boolean)
    .map((text, i) => (i === 0 ? `<strong>${escapeHtml(text)}</strong>` : `<span>${escapeHtml(text)}</span>`))
    .join('');
  els.reviewTotal.textContent = formatPrice(totalPrice(), state.settings.currency);
  els.reviewPolicy.textContent = state.settings.cancellationPolicy || '';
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

// Shown when a field loses focus and again on Continue.
const FIELD_CHECKS = [
  ['custName', (v) => (v.length < 2 ? 'Enter your full name.' : null)],
  ['custPhone', (v) => (PK_PHONE_RE.test(v) ? null : 'Enter a valid Pakistani mobile number, e.g. 03001234567.')],
  ['custEmail', (v) => (!v || EMAIL_RE.test(v) ? null : 'Enter a valid email address.')],
];

/** People type numbers with spaces and dashes, so those are not an error. */
function readCustomer() {
  state.customer.name = els.custName.value.trim();
  state.customer.phone = els.custPhone.value.replace(/[\s-]/g, '');
  state.customer.email = els.custEmail.value.trim();
  state.notes = els.custNotes.value.trim();
}

function initDetailFields() {
  let pressing = false;
  document.addEventListener('pointerdown', () => { pressing = true; }, true);
  ['pointerup', 'pointercancel'].forEach((type) => document.addEventListener(type, () => { pressing = false; }, true));

  FIELD_CHECKS.forEach(([key, check]) => {
    const field = els[key];
    const value = () => (key === 'custPhone' ? field.value.replace(/[\s-]/g, '') : field.value.trim());
    const show = () => { if (value()) setFieldError(field, check(value())); };
    // An error that appears mid-click would move the button from under the
    // pointer and lose the click, so wait until the press is over.
    field.addEventListener('blur', () => {
      if (pressing) document.addEventListener('pointerup', () => setTimeout(show), { once: true });
      else show();
    });
    field.addEventListener('input', () => {
      if (field.closest('.has-error') && !check(value())) setFieldError(field, null);
    });
  });
  // Enter in a field goes on, as it would in any form.
  qs('[data-step-panel="5"]').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('input')) {
      e.preventDefault();
      handleNext();
    }
  });
}

function validateStep(step) {
  if (step === 1 && !isStepDone(1)) { showInlineNote(els.branchList, 'Please select a branch to continue.'); return false; }
  if (step === 2 && !isStepDone(2)) { showInlineNote(els.serviceGroups, 'Please select at least one service.'); return false; }
  if (step === 3 && !isStepDone(3)) { showInlineNote(els.dateGrid, 'Please choose a date.'); return false; }
  if (step === 4 && !isStepDone(4)) { showSlotNote('Please select a time to continue.'); els.slotNote.scrollIntoView({ block: 'nearest' }); return false; }
  if (step === 5) {
    readCustomer();
    const values = { custName: state.customer.name, custPhone: state.customer.phone, custEmail: state.customer.email };
    const errors = FIELD_CHECKS.map(([key, check]) => {
      const message = check(values[key]);
      setFieldError(els[key], message);
      return message;
    });
    if (!errors.some(Boolean)) return true;
    qs('[data-step-panel="5"] .has-error input')?.focus();
    return false;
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
  note.scrollIntoView({ block: 'nearest' });
  // The note stays until the visitor makes a choice.
  container.addEventListener('change', () => note.remove(), { once: true });
}

// --- navigation --------------------------------------------------------
// Each step is a browser history entry, so the phone's Back button returns to
// the previous step instead of leaving the page. `depth` counts our entries.
function historyDepth() { return window.history.state?.depth ?? 0; }

async function goToStep(step, { moved = true, record = true } = {}) {
  if (state.step === 5) readCustomer();
  state.step = step;
  if (step === TOTAL_STEPS) state.editing = false;
  if (moved && record) window.history.pushState({ step, depth: historyDepth() + 1 }, '');
  else if (record) window.history.replaceState({ step, depth: 0 }, ''); // page load: earlier entries are stale

  if (step === 3) renderDateStep();
  if (step === 6) renderReview();
  refresh();
  renderStepPanels(moved);
  if (step === 4) await loadAvailabilityAndRenderSlots();
}

async function handleNext() {
  if (state.submitting) return;
  if (!validateStep(state.step)) return;
  hideError();
  if (state.step === TOTAL_STEPS) {
    await submitBooking();
    return;
  }
  // After a change from the review, skip the steps that are still fine.
  await goToStep(state.editing ? furthestStep() : state.step + 1);
}

function handleBack() {
  hideError();
  if (historyDepth() > 0) window.history.back();
  else if (state.step > 1) goToStep(state.step - 1);
}

/** Jump from the step bar or a Change button on the review. */
function jumpTo(step) {
  hideError();
  if (state.step === 5) readCustomer();
  if (state.step === TOTAL_STEPS || furthestStep() === TOTAL_STEPS) state.editing = true;
  goToStep(Math.min(step, furthestStep()));
}

function handleHistory(e) {
  const isBooked = els.successScreen.style.display !== 'none';
  if (isBooked || state.submitting || !e.state?.step) return;
  if (state.step === 5) readCustomer();
  goToStep(Math.min(e.state.step, furthestStep()), { record: false });
}

// --- submission --------------------------------------------------------
function hideError() {
  if (els.errorBanner) els.errorBanner.style.display = 'none';
}
function showError(message) {
  if (!els.errorBanner) return;
  els.errorMessage.textContent = message;
  els.retryBtn.textContent = state.step === TOTAL_STEPS ? 'Try Again' : 'Got It';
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
      state.editing = true; // their details are still there, so return to the review after
      state.submitting = false;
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
    refresh();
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
  if (historyDepth() > 0) window.history.go(-historyDepth()); // Back now leaves the page as usual
  els.successNumber.textContent = data.booking.bookingNumber;
  els.successMeta.textContent = `${shortBranchName(branchName || '')}, ${data.dateLabel}, ${friendlyTime(data.booking.startTime)}`;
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
  if (els.retryBtn) {
    els.retryBtn.addEventListener('click', () => {
      if (state.step === TOTAL_STEPS) handleNext();
      else hideError();
    });
  }
  els.stepper.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (btn) jumpTo(Number(btn.closest('[data-step-index]').dataset.stepIndex));
  });
  els.wizard.addEventListener('click', (e) => {
    const change = e.target.closest('[data-goto]');
    const slot = e.target.closest('.slot-btn');
    if (change) jumpTo(Number(change.dataset.goto));
    if (slot) chooseSlot(slot);
  });
  els.dateGrid.addEventListener('change', (e) => setDate(e.target.value));
  els.dayPrev.addEventListener('click', () => switchDay(-1));
  els.dayNext.addEventListener('click', () => switchDay(1));
  window.history.scrollRestoration = 'manual'; // each step sets its own scroll position
  window.addEventListener('popstate', handleHistory);
  initDetailFields();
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
    // "Check a Booking" links elsewhere on the site come here as book.html#lookup.
    if (window.location.hash === '#lookup') els.lookupToggle.click();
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
  const hasPreDate = Boolean(state.branchId && state.selectedServiceIds.size && /^\d{4}-\d{2}-\d{2}$/.test(preDate || '') && preDate >= todayDateString() && preDate <= lastBookableDate());
  if (hasPreDate) {
    state.date = preDate;
    state.startTime = params.get('time') || null;
  }

  renderBranchList();
  renderServiceGroups();

  if (!hasPreDate) {
    await goToStep(state.branchId ? 2 : 1, { moved: false });
    return;
  }
  await goToStep(4, { moved: false });
  // Drop the time if someone else has booked it since the home page loaded.
  if (state.startTime && !els.slotGroups.querySelector('.slot-btn.is-selected:not(:disabled)')) {
    state.startTime = null;
    refresh();
    if (!els.slotNote.textContent) showSlotNote('That time is no longer free. Please choose another.');
  }
}

document.addEventListener('DOMContentLoaded', init);
