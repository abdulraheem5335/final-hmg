import { requireAdmin, shortBranch, shortDate } from '../admin-common.js';
import { adminApi, ApiRequestError } from '../admin-api.js';
import { STATUS_LABELS, phoneLink } from '../booking-modal.js';
import { initDialog, openDialog } from '../dialog.js';
import { formatPrice, friendlyTime, escapeHtml } from '/js/format.js';

const state = { q: '', page: 1, limit: 20, isSuperadmin: true };

function row(c) {
  return `
    <tr>
      <td data-label="Customer"><strong>${escapeHtml(c.name)}</strong><span class="sub">${escapeHtml(c.phone)}</span></td>
      <td data-label="Bookings" class="num">${c.totalBookings}</td>
      <td data-label="Completed" class="num">${c.completedBookings}</td>
      <td data-label="Cancelled" class="num">${c.cancelledBookings}</td>
      <td data-label="Spent" class="num">${formatPrice(c.totalSpent)}</td>
      <td data-label="Last Visit">${c.lastVisit ? new Date(c.lastVisit).toLocaleDateString('en-GB') : '—'}</td>
      <td class="row-actions"><button type="button" class="btn btn--outline btn--sm" data-view-customer="${c._id}">View</button></td>
    </tr>`;
}

async function load() {
  const tbody = document.querySelector('[data-customers-body]');
  tbody.innerHTML = '<tr><td colspan="7">Loading…</td></tr>';
  try {
    const { data, pagination } = await adminApi.get('/customers', { q: state.q || undefined, page: state.page, limit: state.limit });
    tbody.innerHTML = data.length ? data.map(row).join('') : '<tr><td colspan="7"><div class="empty-state"><h3>No customers found</h3><p>Bookings will create customer profiles automatically.</p></div></td></tr>';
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
    <span>Page ${pagination.page} of ${pagination.pages}, ${pagination.total} ${pagination.total === 1 ? 'customer' : 'customers'}</span>
    <div class="pagination__btns">
      <button type="button" class="btn btn--outline btn--sm" data-prev-page ${pagination.page <= 1 ? 'disabled' : ''}>Previous</button>
      <button type="button" class="btn btn--outline btn--sm" data-next-page ${pagination.page >= pagination.pages ? 'disabled' : ''}>Next</button>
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
  openDialog(overlay());

  try {
    const { data } = await adminApi.get(`/customers/${id}`);
    const { customer: c, bookings } = data;
    overlay().querySelector('[data-modal-title]').textContent = c.name;
    body.innerHTML = `
      <dl class="facts">
        <div><dt>Bookings</dt><dd class="big">${c.totalBookings}</dd></div>
        <div><dt>Total Spent</dt><dd class="big">${formatPrice(c.totalSpent)}</dd></div>
        <div><dt>Last Visit</dt><dd class="big">${c.lastVisit ? new Date(c.lastVisit).toLocaleDateString('en-GB') : '—'}</dd></div>
      </dl>
      <dl class="facts">
        <div><dt>Phone</dt><dd>${phoneLink(c.phone)}</dd></div>
        ${c.email ? `<div><dt>Email</dt><dd>${escapeHtml(c.email)}</dd></div>` : ''}
        ${c.favouriteServiceNames?.length ? `<div><dt>Favourite Services</dt><dd>${c.favouriteServiceNames.map(escapeHtml).join(', ')}</dd></div>` : ''}
      </dl>
      <h3>Booking History</h3>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Date</th>${state.isSuperadmin ? '<th>Branch</th>' : ''}<th>Services</th><th>Status</th></tr></thead>
          <tbody>
            ${bookings
              .map(
                (b) => `<tr>
                <td data-label="Date">${shortDate(b.date)}, ${friendlyTime(b.startTime)}</td>
                ${state.isSuperadmin ? `<td data-label="Branch">${b.branch ? escapeHtml(shortBranch(b.branch.name)) : '—'}</td>` : ''}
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
  initDialog(overlay());
}

async function init() {
  const user = await requireAdmin();
  state.isSuperadmin = user.role === 'superadmin';
  wire();
  await load();
}

document.addEventListener('DOMContentLoaded', init);
