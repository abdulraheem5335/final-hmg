import { requireAdmin, shortBranch } from '../admin-common.js';
import { adminApi, ApiRequestError } from '../admin-api.js';
import { initBookingModal, STATUS_LABELS } from '../booking-modal.js';
import { formatPrice, friendlyTime, escapeHtml, todayDateString } from '/js/format.js';

let modal;

function greeting(name) {
  const hour = new Date().getHours();
  const part = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  return `Good ${part}, ${name.split(' ')[0]}`;
}

async function loadTodayBookings(isSuperadmin) {
  const tbody = document.querySelector('[data-today-bookings]');
  const cols = isSuperadmin ? 6 : 5;
  try {
    // Branch-local "today" (Asia/Karachi), matching how the server tags
    // every booking's `date` field - new Date().toISOString() would use
    // UTC instead and silently query the wrong day for ~5 hours of every
    // day (Karachi 00:00-04:59 is still "yesterday" in UTC).
    const today = todayDateString();
    const { data } = await adminApi.get('/bookings', { date: today, limit: 10 });
    if (!data.length) {
      tbody.innerHTML = `<tr><td colspan="${cols}"><div class="empty-state">No bookings for today yet.</div></td></tr>`;
      return;
    }
    tbody.innerHTML = data
      .map(
        (b) => `
      <tr>
        <td data-label="Time" class="nowrap"><strong>${friendlyTime(b.startTime)}</strong></td>
        <td data-label="Customer">${escapeHtml(b.customer.name)}<span class="sub">${escapeHtml(b.customer.phone)}</span></td>
        <td data-label="Services">${b.services.map((s) => escapeHtml(s.name)).join(', ')}</td>
        ${isSuperadmin ? `<td data-label="Branch">${b.branch ? escapeHtml(shortBranch(b.branch.name)) : '—'}</td>` : ''}
        <td data-label="Status"><span class="pill pill--${b.status}">${STATUS_LABELS[b.status]}</span></td>
        <td class="row-actions"><button type="button" class="btn btn--outline btn--sm" data-view-booking="${b._id}">View</button></td>
      </tr>`
      )
      .join('');
    tbody.querySelectorAll('[data-view-booking]').forEach((btn) => btn.addEventListener('click', () => modal.open(btn.dataset.viewBooking)));
  } catch {
    tbody.innerHTML = `<tr><td colspan="${cols}">Couldn’t load today’s bookings.</td></tr>`;
  }
}

function renderOverviewError(message) {
  document.querySelector('[data-stat-grid]').innerHTML = `<p role="alert">${escapeHtml(message)}</p>`;
  ['[data-period-stats]', '[data-popular-services]', '[data-active-branch]'].forEach((sel) => {
    document.querySelector(sel).innerHTML = '<p>Couldn’t load.</p>';
  });
}

async function loadOverview() {
  let data;
  try {
    ({ data } = await adminApi.get('/dashboard/overview'));
  } catch (err) {
    renderOverviewError(err instanceof ApiRequestError ? err.message : 'Couldn’t load dashboard data. Please refresh the page.');
    return;
  }

  // Each count opens the bookings it counts.
  const list = `/admin/bookings.html?date=${todayDateString()}`;
  document.querySelector('[data-stat-grid]').innerHTML = `
    <a class="tally" href="${list}"><span class="tally__n">${data.today.bookings}</span><span>Bookings Today</span></a>
    <a class="tally" href="${list}&status=pending"><span class="tally__n">${data.today.pending}</span><span>Pending</span></a>
    <a class="tally" href="${list}&status=confirmed"><span class="tally__n">${data.today.confirmed}</span><span>Confirmed</span></a>
    <div class="tally"><span class="tally__n tally__n--money">${formatPrice(data.today.revenue, data.currency)}</span><span>Today’s Revenue</span></div>
  `;

  const bookings = (n) => `${n} ${n === 1 ? 'booking' : 'bookings'}`;
  document.querySelector('[data-period-stats]').innerHTML = `
    <dl class="lines">
      <div><dt>Last 7 days</dt><dd>${bookings(data.week.bookings)}<span class="sub">${formatPrice(data.week.revenue, data.currency)} completed</span></dd></div>
      <div><dt>Last 30 days</dt><dd>${bookings(data.month.bookings)}<span class="sub">${formatPrice(data.month.revenue, data.currency)} completed</span></dd></div>
      <div><dt>Cancelled or no-show, 30 days</dt><dd>${data.cancellationRate}%</dd></div>
    </dl>
  `;

  document.querySelector('[data-popular-services]').innerHTML = data.popularServices.length
    ? `<dl class="lines">${data.popularServices.map((s) => `<div><dt>${escapeHtml(s.name)}</dt><dd>${s.count}</dd></div>`).join('')}</dl><p class="field-hint">Times booked in the last 30 days.</p>`
    : '<p>No bookings in the last 30 days yet.</p>';

  document.querySelector('[data-active-branch]').innerHTML = data.mostActiveBranch
    ? `<dl class="lines"><div><dt>${escapeHtml(shortBranch(data.mostActiveBranch.branch))}</dt><dd>${data.mostActiveBranch.count}</dd></div></dl><p class="field-hint">Bookings in the last 30 days.</p>`
    : '<p>No bookings in the last 30 days yet.</p>';
}

async function init() {
  const user = await requireAdmin();
  const isSuperadmin = user.role === 'superadmin';
  document.querySelector('[data-greeting]').textContent = greeting(user.name);
  if (!isSuperadmin && user.branch) {
    document.querySelector('[data-greeting-note]').textContent = `Here’s what’s happening at ${user.branch.name} today.`;
  }
  const load = () => Promise.all([loadOverview(), loadTodayBookings(isSuperadmin)]);
  modal = initBookingModal({ onChange: load });
  await load();
}

document.addEventListener('DOMContentLoaded', init);
