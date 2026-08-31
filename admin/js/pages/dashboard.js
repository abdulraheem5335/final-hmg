import { requireAdmin } from '../admin-common.js';
import { adminApi, ApiRequestError } from '../admin-api.js';
import { formatPrice, friendlyTime, escapeHtml, todayDateString } from '/js/format.js';

const STATUS_LABELS = { pending: 'Pending', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled', no_show: 'No-show' };

function greeting(name) {
  const hour = new Date().getHours();
  const part = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  return `Good ${part}, ${name.split(' ')[0]}`;
}

async function loadTodayBookings(isSuperadmin) {
  const tbody = document.querySelector('[data-today-bookings]');
  const cols = isSuperadmin ? 5 : 4;
  try {
    // Branch-local "today" (Asia/Karachi), matching how the server tags
    // every booking's `date` field - new Date().toISOString() would use
    // UTC instead and silently query the wrong day for ~5 hours of every
    // day (Karachi 00:00-04:59 is still "yesterday" in UTC).
    const today = todayDateString();
    const { data } = await adminApi.get('/bookings', { date: today, limit: 10 });
    if (!data.length) {
      tbody.innerHTML = `<tr><td colspan="${cols}"><div class="empty-state" style="padding:24px;">No bookings for today yet.</div></td></tr>`;
      return;
    }
    tbody.innerHTML = data
      .map(
        (b) => `
      <tr>
        <td data-label="Time">${friendlyTime(b.startTime)}</td>
        <td data-label="Customer">${escapeHtml(b.customer.name)}<br><span style="color:var(--a-ink-soft); font-size:0.78rem;">${escapeHtml(b.customer.phone)}</span></td>
        <td data-label="Services">${b.services.map((s) => escapeHtml(s.name)).join(', ')}</td>
        ${isSuperadmin ? `<td data-label="Branch">${b.branch ? escapeHtml(b.branch.name) : '—'}</td>` : ''}
        <td data-label="Status"><span class="pill pill--${b.status}">${STATUS_LABELS[b.status]}</span></td>
      </tr>`
      )
      .join('');
  } catch {
    tbody.innerHTML = `<tr><td colspan="${cols}">Couldn't load today's bookings.</td></tr>`;
  }
}

function renderOverviewError(message) {
  const statGrid = document.querySelector('[data-stat-grid]');
  if (statGrid) {
    statGrid.innerHTML = `<div class="stat-card" style="grid-column:1 / -1;"><p style="color:var(--a-danger, #c0392b);">${escapeHtml(message)}</p></div>`;
  }
  ['[data-period-stats]', '[data-popular-services]', '[data-active-branch]'].forEach((sel) => {
    const el = document.querySelector(sel);
    if (el) el.innerHTML = `<p style="color:var(--a-ink-soft);">Couldn't load.</p>`;
  });
}

async function loadOverview() {
  let data;
  try {
    ({ data } = await adminApi.get('/dashboard/overview'));
  } catch (err) {
    renderOverviewError(err instanceof ApiRequestError ? err.message : "Couldn't load dashboard data. Please refresh the page.");
    return;
  }

  document.querySelector('[data-stat-grid]').innerHTML = `
    <div class="stat-card"><div class="stat-card__label">Today's Bookings</div><div class="stat-card__value">${data.today.bookings}</div></div>
    <div class="stat-card"><div class="stat-card__label">Pending</div><div class="stat-card__value">${data.today.pending}</div></div>
    <div class="stat-card"><div class="stat-card__label">Confirmed</div><div class="stat-card__value">${data.today.confirmed}</div></div>
    <div class="stat-card"><div class="stat-card__label">Today's Revenue</div><div class="stat-card__value">${formatPrice(data.today.revenue, data.currency)}</div></div>
  `;

  document.querySelector('[data-period-stats]').innerHTML = `
    <div class="summary-line"><strong>${data.week.bookings}</strong> bookings this week · ${formatPrice(data.week.revenue, data.currency)} completed revenue</div>
    <div style="height:12px;"></div>
    <div class="summary-line"><strong>${data.month.bookings}</strong> bookings this month · ${formatPrice(data.month.revenue, data.currency)} completed revenue</div>
    <div style="height:12px;"></div>
    <div class="summary-line">Cancellation rate (30d): <strong>${data.cancellationRate}%</strong></div>
  `;

  const popEl = document.querySelector('[data-popular-services]');
  popEl.innerHTML = data.popularServices.length
    ? data.popularServices.map((s) => `<div style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px solid var(--a-line); font-size:0.86rem;"><span>${escapeHtml(s.name)}</span><span style="font-weight:600;">${s.count}</span></div>`).join('')
    : '<p>No bookings in the last 30 days yet.</p>';

  const branchEl = document.querySelector('[data-active-branch]');
  branchEl.innerHTML = data.mostActiveBranch
    ? `<div style="font-size:1.1rem; font-weight:700;">${escapeHtml(data.mostActiveBranch.branch)}</div><p>${data.mostActiveBranch.count} bookings in the last 30 days</p>`
    : '<p>No bookings in the last 30 days yet.</p>';
}

async function init() {
  const user = await requireAdmin();
  const isSuperadmin = user.role === 'superadmin';
  document.querySelector('[data-greeting]').textContent = greeting(user.name);
  const subtitle = document.querySelector('[data-greeting]').nextElementSibling;
  if (subtitle && !isSuperadmin && user.branch) {
    subtitle.textContent = `Here's what's happening at ${user.branch.name} today.`;
  }
  await Promise.all([loadOverview(), loadTodayBookings(isSuperadmin)]);
}

document.addEventListener('DOMContentLoaded', init);
