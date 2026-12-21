import { requireAdmin, shortBranch } from '../admin-common.js';
import { adminApi } from '../admin-api.js';
import { initBookingModal, STATUS_LABELS } from '../booking-modal.js';
import { friendlyTime, todayDateString, addDaysToDateString, escapeHtml } from '/js/format.js';

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const state = { view: 'week', anchor: todayDateString(), branch: '', isSuperadmin: true };
let modal;

function parts(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return { y, m, d };
}
function dayOfWeek(dateStr) {
  const { y, m, d } = parts(dateStr);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
function startOfWeek(dateStr) {
  return addDaysToDateString(dateStr, -dayOfWeek(dateStr));
}
function startOfMonth(dateStr) {
  const { y, m } = parts(dateStr);
  return `${y}-${String(m).padStart(2, '0')}-01`;
}
function daysInMonth(dateStr) {
  const { y, m } = parts(dateStr);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

async function loadBranchOptions() {
  // Meaningless for a branch-scoped user - see the same note in
  // bookings.js. The select is hidden via data-superadmin-only; skip
  // the fetch too rather than populating a control nobody can see.
  if (!state.isSuperadmin) return;
  const sel = document.querySelector('[data-cal-branch]');
  try {
    const { data } = await adminApi.get('/branches', { includeInactive: 'true' });
    data.forEach((b) => {
      const opt = document.createElement('option');
      opt.value = b._id;
      opt.textContent = shortBranch(b.name);
      sel.appendChild(opt);
    });
  } catch { /* ignore */ }
}

function updateLabel() {
  const label = document.querySelector('[data-cal-label]');
  if (state.view === 'day') {
    label.textContent = friendlyLabelForDate(state.anchor);
  } else if (state.view === 'week') {
    const start = startOfWeek(state.anchor);
    const end = addDaysToDateString(start, 6);
    label.textContent = `${shortLabel(start)} – ${shortLabel(end)}`;
  } else {
    const { y, m } = parts(state.anchor);
    label.textContent = `${MONTH_NAMES[m - 1]} ${y}`;
  }
}
function shortLabel(dateStr) {
  const { m, d } = parts(dateStr);
  return `${MONTH_NAMES[m - 1].slice(0, 3)} ${d}`;
}
function friendlyLabelForDate(dateStr) {
  const { y, m, d } = parts(dateStr);
  return new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
}

async function fetchBookings(dateFrom, dateTo) {
  const { data } = await adminApi.get('/bookings', {
    dateFrom,
    dateTo,
    branch: state.isSuperadmin ? state.branch || undefined : undefined,
    limit: 300,
  });
  return data.filter((b) => b.status !== 'cancelled');
}

function chipHtml(b) {
  return `<button type="button" class="cal-booking-chip" data-view-booking="${b._id}">
    <strong>${friendlyTime(b.startTime)}</strong>
    ${escapeHtml(b.customer.name)}
    <span class="sub">${b.services.map((s) => escapeHtml(s.name)).join(', ')}</span>
    <span class="pill pill--${b.status}">${STATUS_LABELS[b.status]}</span>
  </button>`;
}

async function renderDay() {
  const body = document.querySelector('[data-cal-body]');
  body.innerHTML = '<p>Loading…</p>';
  const bookings = (await fetchBookings(state.anchor, state.anchor)).sort((a, b) => a.startTime.localeCompare(b.startTime));

  if (!bookings.length) {
    body.innerHTML = '<div class="empty-state"><h3>No bookings on this day</h3><p>Try another date or branch.</p></div>';
  } else {
    body.innerHTML = `<div class="table-wrap"><table class="data-table">
      <thead><tr><th>Time</th><th>Customer</th>${state.isSuperadmin ? '<th>Branch</th>' : ''}<th>Services</th><th>Status</th><td></td></tr></thead>
      <tbody>${bookings
        .map(
          (b) => `<tr>
          <td data-label="Time">${friendlyTime(b.startTime)}</td>
          <td data-label="Customer">${escapeHtml(b.customer.name)}<span class="sub">${escapeHtml(b.customer.phone)}</span></td>
          ${state.isSuperadmin ? `<td data-label="Branch">${b.branch ? escapeHtml(shortBranch(b.branch.name)) : '—'}</td>` : ''}
          <td data-label="Services">${b.services.map((s) => escapeHtml(s.name)).join(', ')}</td>
          <td data-label="Status"><span class="pill pill--${b.status}">${STATUS_LABELS[b.status]}</span></td>
          <td class="row-actions"><button type="button" class="btn btn--outline btn--sm" data-view-booking="${b._id}">View</button></td>
        </tr>`
        )
        .join('')}</tbody>
    </table></div>`;
  }
  wireChips(body);
}

async function renderWeek() {
  const body = document.querySelector('[data-cal-body]');
  body.innerHTML = '<p>Loading…</p>';
  const start = startOfWeek(state.anchor);
  const end = addDaysToDateString(start, 6);
  const bookings = await fetchBookings(start, end);
  const today = todayDateString();

  const byDate = {};
  for (let i = 0; i < 7; i += 1) byDate[addDaysToDateString(start, i)] = [];
  bookings.forEach((b) => { if (byDate[b.date]) byDate[b.date].push(b); });
  Object.values(byDate).forEach((arr) => arr.sort((a, b) => a.startTime.localeCompare(b.startTime)));

  body.innerHTML = `<div class="week-grid">${Object.entries(byDate)
    .map(([date, list]) => {
      const { d } = parts(date);
      return `<div class="week-col">
        <h2 class="week-col__head ${date === today ? 'is-today' : ''}">${DOW[dayOfWeek(date)]} ${d}</h2>
        <div class="week-col__body">
          ${list.length ? list.map(chipHtml).join('') : '<p>No bookings</p>'}
        </div>
      </div>`;
    })
    .join('')}</div>`;
  wireChips(body);
}

async function renderMonth() {
  const body = document.querySelector('[data-cal-body]');
  body.innerHTML = '<p>Loading…</p>';
  const monthStart = startOfMonth(state.anchor);
  const totalDays = daysInMonth(state.anchor);
  const monthEnd = addDaysToDateString(monthStart, totalDays - 1);
  const gridStart = startOfWeek(monthStart);
  const gridEnd = addDaysToDateString(startOfWeek(monthEnd), 6);

  const bookings = await fetchBookings(gridStart, gridEnd);
  const countByDate = {};
  bookings.forEach((b) => { countByDate[b.date] = (countByDate[b.date] || 0) + 1; });

  const today = todayDateString();
  const cells = [];
  let cursor = gridStart;
  while (cursor <= gridEnd) {
    const inMonth = monthStart.slice(0, 7) === cursor.slice(0, 7);
    const count = countByDate[cursor] || 0;
    cells.push(`<button type="button" class="month-cell ${cursor === today ? 'is-today' : ''} ${inMonth ? '' : 'is-out'}" data-goto-day="${cursor}" aria-label="${friendlyLabelForDate(cursor)}, ${count || 'no'} booking${count === 1 ? '' : 's'}">
      <span class="d">${parts(cursor).d}${cursor === today ? ' <span class="today-word">Today</span>' : ''}</span>
      ${count ? `<span class="count">${count}<span class="count-word"> booking${count > 1 ? 's' : ''}</span></span>` : ''}
    </button>`);
    cursor = addDaysToDateString(cursor, 1);
  }

  body.innerHTML = `
    <div class="month-grid" aria-hidden="true">${DOW.map((d) => `<div class="month-dow">${d}</div>`).join('')}</div>
    <div class="month-grid">${cells.join('')}</div>
  `;
  body.querySelectorAll('[data-goto-day]').forEach((cell) => {
    cell.addEventListener('click', () => {
      state.anchor = cell.dataset.gotoDay;
      state.view = 'day';
      setActiveViewButton();
      render();
    });
  });
}

function wireChips(scope) {
  scope.querySelectorAll('[data-view-booking]').forEach((el) => {
    el.addEventListener('click', () => modal.open(el.dataset.viewBooking));
  });
}

function setActiveViewButton() {
  document.querySelectorAll('[data-cal-view]').forEach((btn) => {
    const isActive = btn.dataset.calView === state.view;
    btn.classList.toggle('is-active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });
}

async function render() {
  updateLabel();
  if (state.view === 'day') await renderDay();
  else if (state.view === 'week') await renderWeek();
  else await renderMonth();
}

function step(direction) {
  if (state.view === 'day') state.anchor = addDaysToDateString(state.anchor, direction);
  else if (state.view === 'week') state.anchor = addDaysToDateString(state.anchor, direction * 7);
  else {
    const { y, m } = parts(state.anchor);
    const newMonth = m - 1 + direction;
    const newY = y + Math.floor(newMonth / 12);
    const normMonth = ((newMonth % 12) + 12) % 12;
    state.anchor = `${newY}-${String(normMonth + 1).padStart(2, '0')}-01`;
  }
}

function wireControls() {
  document.querySelector('[data-cal-prev]').addEventListener('click', () => { step(-1); render(); });
  document.querySelector('[data-cal-next]').addEventListener('click', () => { step(1); render(); });
  document.querySelector('[data-cal-today]').addEventListener('click', () => { state.anchor = todayDateString(); render(); });
  document.querySelector('[data-cal-branch]').addEventListener('change', (e) => { state.branch = e.target.value; render(); });
  document.querySelectorAll('[data-cal-view]').forEach((btn) => {
    btn.addEventListener('click', () => { state.view = btn.dataset.calView; setActiveViewButton(); render(); });
  });
}

async function init() {
  const user = await requireAdmin();
  state.isSuperadmin = user.role === 'superadmin';
  modal = initBookingModal({ onChange: render });
  await loadBranchOptions();
  wireControls();
  await render();
}

document.addEventListener('DOMContentLoaded', init);
