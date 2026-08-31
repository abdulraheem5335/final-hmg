import { requireAdmin } from '../admin-common.js';
import { adminApi, ApiRequestError } from '../admin-api.js';
import { STATUS_LABELS } from '../booking-modal.js';
import { formatPrice, friendlyTime, friendlyDate, escapeHtml } from '/js/format.js';

const state = { q: '', page: 1, limit: 20, isSuperadmin: true };

function row(c) {
  return `
    <tr>
      <td data-label="Customer"><strong>${escapeHtml(c.name)}</strong><br><span style="color:var(--a-ink-soft); font-size:0.78rem;">${escapeHtml(c.phone)}</span></td>
      <td data-label="Total" class="num">${c.totalBookings}</td>
      <td data-label="Completed" class="num">${c.completedBookings}</td>
      <td data-label="Cancelled" class="num">${c.cancelledBookings}</td>
      <td data-label="Spent" class="num">${formatPrice(c.totalSpent)}</td>
      <td data-label="Last Visit">${c.lastVisit ? new Date(c.lastVisit).toLocaleDateString('en-GB') : '—'}</td>
      <td><button class="btn btn--outline btn--sm" data-view-customer="${c._id}">View</button></td>
    </tr>`;
}

async function load() {
  const tbody = document.querySelector('[data-customers-body]');
  tbody.innerHTML = '<tr><td colspan="7">Loading…</td></tr>';
  try {
    const { data, pagination } = await adminApi.get('/customers', { q: state.q || undefined, page: state.page, limit: state.limit });
    tbody.innerHTML = data.length ? data.map(row).join('') : '<tr><td colspan="7"><div class="empty-state"><h4>No customers found</h4><p>Bookings will create customer profiles automatically.</p></div></td></tr>';
    tbody.querySelectorAll('[data-view-customer]').forEach((btn) => btn.addEventListener('click', () => openCustomer(btn.dataset.viewCustomer)));
    renderPagination(pagination);
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="7"><div class="alert alert--error">${err instanceof ApiRequestError ? err.message : 'Could not load customers.'}</div></td></tr>`;
  }
}

function renderPagination(pagination) {
  const el = document.querySelector('[data-pagination]');
  if (!pagination || pagination.total === 0) { el.innerHTML = ''; return; }
  el.innerHTML = `
    <span>Page ${pagination.page} of ${pagination.pages} · ${pagination.total} customers</span>
    <div class="pagination__btns">
      <button class="btn btn--outline btn--sm" data-prev-page ${pagination.page <= 1 ? 'disabled' : ''}>Previous</button>
      <button class="btn btn--outline btn--sm" data-next-page ${pagination.page >= pagination.pages ? 'disabled' : ''}>Next</button>
    </div>`;
  const prev = el.querySelector('[data-prev-page]');
  const next = el.querySelector('[data-next-page]');
  if (prev) prev.addEventListener('click', () => { state.page -= 1; load(); });
  if (next) next.addEventListener('click', () => { state.page += 1; load(); });
}

const overlay = () => document.querySelector('[data-customer-modal]');

async function openCustomer(id) {
  const body = overlay().querySelector('[data-modal-body]');
  overlay().querySelector('[data-modal-title]').textContent = 'Loading…';
  body.innerHTML = '<p>Loading…</p>';
  overlay().classList.add('is-open');

  try {
    const { data } = await adminApi.get(`/customers/${id}`);
    const { customer: c, bookings } = data;
    overlay().querySelector('[data-modal-title]').textContent = c.name;
    body.innerHTML = `
      <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:12px; margin-bottom:24px;">
        <div class="stat-card" style="box-shadow:none;"><div class="stat-card__label">Total Visits</div><div class="stat-card__value" style="font-size:1.4rem;">${c.totalBookings}</div></div>
        <div class="stat-card" style="box-shadow:none;"><div class="stat-card__label">Total Spent</div><div class="stat-card__value" style="font-size:1.4rem;">${formatPrice(c.totalSpent)}</div></div>
        <div class="stat-card" style="box-shadow:none;"><div class="stat-card__label">Last Appointment</div><div class="stat-card__value" style="font-size:1rem;">${c.lastVisit ? new Date(c.lastVisit).toLocaleDateString('en-GB') : '—'}</div></div>
      </div>
      ${c.favouriteServiceNames?.length ? `<p style="margin-bottom:20px; font-size:0.86rem;"><strong>Favourite services:</strong> ${c.favouriteServiceNames.map(escapeHtml).join(', ')}</p>` : ''}
      <p style="margin-bottom:10px; font-size:0.86rem;"><strong>Phone:</strong> ${escapeHtml(c.phone)}${c.email ? ` · <strong>Email:</strong> ${escapeHtml(c.email)}` : ''}</p>
      <h4 style="font-size:0.86rem; margin:20px 0 10px;">Booking History</h4>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Date</th>${state.isSuperadmin ? '<th>Branch</th>' : ''}<th>Services</th><th>Status</th></tr></thead>
          <tbody>
            ${bookings
              .map(
                (b) => `<tr>
                <td data-label="Date">${friendlyDate(b.date)}, ${friendlyTime(b.startTime)}</td>
                ${state.isSuperadmin ? `<td data-label="Branch">${b.branch ? escapeHtml(b.branch.name) : '—'}</td>` : ''}
                <td data-label="Services">${b.services.map((s) => escapeHtml(s.name)).join(', ')}</td>
                <td data-label="Status"><span class="pill pill--${b.status}">${STATUS_LABELS[b.status]}</span></td>
              </tr>`
              )
              .join('') || `<tr><td colspan="${state.isSuperadmin ? 4 : 3}">No bookings yet.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
  } catch (err) {
    body.innerHTML = `<div class="alert alert--error">${err instanceof ApiRequestError ? err.message : 'Could not load this customer.'}</div>`;
  }
}

function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

function wire() {
  document.querySelector('[data-filter-q]').addEventListener(
    'input',
    debounce((e) => { state.q = e.target.value.trim(); state.page = 1; load(); }, 400)
  );
  document.querySelector('[data-modal-close]').addEventListener('click', () => overlay().classList.remove('is-open'));
  overlay().addEventListener('click', (e) => { if (e.target === overlay()) overlay().classList.remove('is-open'); });
}

async function init() {
  const user = await requireAdmin();
  state.isSuperadmin = user.role === 'superadmin';
  wire();
  await load();
}

document.addEventListener('DOMContentLoaded', init);
