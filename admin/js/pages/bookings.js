import { requireAdmin, shortDate, shortBranch } from '../admin-common.js';
import { adminApi, ApiRequestError } from '../admin-api.js';
import { initBookingModal, STATUS_LABELS } from '../booking-modal.js';
import { formatPrice, friendlyTime, escapeHtml } from '/js/format.js';

const state = { q: '', date: '', branch: '', status: '', page: 1, limit: 20, currency: 'PKR', isSuperadmin: true };
let modal;

function colCount() {
  return state.isSuperadmin ? 7 : 6;
}

function bookingRowHtml(b) {
  return `
    <tr>
      <td data-label="Date" class="nowrap"><strong>${shortDate(b.date)}, ${friendlyTime(b.startTime)}</strong><span class="sub">${b.bookingNumber}</span></td>
      <td data-label="Customer">${escapeHtml(b.customer.name)}<span class="sub">${escapeHtml(b.customer.phone)}</span></td>
      ${state.isSuperadmin ? `<td data-label="Branch">${b.branch ? escapeHtml(shortBranch(b.branch.name)) : '—'}</td>` : ''}
      <td data-label="Services">${b.services.map((s) => escapeHtml(s.name)).join(', ')}</td>
      <td data-label="Amount" class="num">${formatPrice(b.totalPrice, state.currency)}</td>
      <td data-label="Status"><span class="pill pill--${b.status}">${STATUS_LABELS[b.status]}</span></td>
      <td class="row-actions"><button type="button" class="btn btn--outline btn--sm" data-view-booking="${b._id}">View</button></td>
    </tr>`;
}

async function loadBranchesForFilter() {
  // Meaningless for a branch-scoped user - every query is force-filtered
  // server-side to their own branch regardless of what this dropdown
  // says (see scopeToBranch in the backend), so showing it would just
  // be confusing. The whole filter control is hidden instead (see
  // wireFilters/init).
  if (!state.isSuperadmin) return;
  const sel = document.querySelector('[data-filter-branch]');
  try {
    const { data } = await adminApi.get('/branches', { includeInactive: 'true' });
    data.forEach((b) => {
      const opt = document.createElement('option');
      opt.value = b._id;
      opt.textContent = shortBranch(b.name);
      sel.appendChild(opt);
    });
  } catch { /* filter still usable without branch list */ }
}

async function loadBookings() {
  const tbody = document.querySelector('[data-bookings-body]');
  tbody.innerHTML = `<tr><td colspan="${colCount()}">Loading…</td></tr>`;

  try {
    const { data, pagination } = await adminApi.get('/bookings', {
      q: state.q || undefined,
      date: state.date || undefined,
      branch: state.isSuperadmin ? state.branch || undefined : undefined,
      status: state.status || undefined,
      page: state.page,
      limit: state.limit,
    });

    if (!data.length) {
      tbody.innerHTML = `<tr><td colspan="${colCount()}"><div class="empty-state"><h3>No bookings found</h3><p>Try adjusting your filters.</p></div></td></tr>`;
    } else {
      tbody.innerHTML = data.map(bookingRowHtml).join('');
      tbody.querySelectorAll('[data-view-booking]').forEach((btn) => {
        btn.addEventListener('click', () => modal.open(btn.dataset.viewBooking));
      });
    }

    renderPagination(pagination);
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="${colCount()}"><div class="alert alert--error">${err instanceof ApiRequestError ? err.message : 'Could not load bookings.'}</div></td></tr>`;
  }
}

function renderPagination(pagination) {
  const el = document.querySelector('[data-pagination]');
  if (!pagination || pagination.total === 0) { el.innerHTML = ''; return; }
  el.innerHTML = `
    <span>Page ${pagination.page} of ${pagination.pages}, ${pagination.total} ${pagination.total === 1 ? 'booking' : 'bookings'}</span>
    <div class="pagination__btns">
      <button type="button" class="btn btn--outline btn--sm" data-prev-page ${pagination.page <= 1 ? 'disabled' : ''}>Previous</button>
      <button type="button" class="btn btn--outline btn--sm" data-next-page ${pagination.page >= pagination.pages ? 'disabled' : ''}>Next</button>
    </div>`;
  const prev = el.querySelector('[data-prev-page]');
  const next = el.querySelector('[data-next-page]');
  if (prev) prev.addEventListener('click', () => { state.page -= 1; loadBookings(); });
  if (next) next.addEventListener('click', () => { state.page += 1; loadBookings(); });
}

function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

function wireFilters() {
  const qInput = document.querySelector('[data-filter-q]');
  const dateInput = document.querySelector('[data-filter-date]');
  const branchSelect = document.querySelector('[data-filter-branch]');
  const statusSelect = document.querySelector('[data-filter-status]');
  const clearBtn = document.querySelector('[data-clear-filters]');

  const params = new URLSearchParams(window.location.search);
  if (params.get('q')) { state.q = params.get('q'); qInput.value = state.q; }
  // The dashboard links here with a day and status already chosen.
  dateInput.value = params.get('date') || '';
  statusSelect.value = params.get('status') || '';
  state.date = dateInput.value;
  state.status = statusSelect.value;

  qInput.addEventListener('input', debounce(() => { state.q = qInput.value.trim(); state.page = 1; loadBookings(); }, 400));
  dateInput.addEventListener('change', () => { state.date = dateInput.value; state.page = 1; loadBookings(); });
  branchSelect.addEventListener('change', () => { state.branch = branchSelect.value; state.page = 1; loadBookings(); });
  statusSelect.addEventListener('change', () => { state.status = statusSelect.value; state.page = 1; loadBookings(); });
  clearBtn.addEventListener('click', () => {
    state.q = ''; state.date = ''; state.branch = ''; state.status = ''; state.page = 1;
    qInput.value = ''; dateInput.value = ''; branchSelect.value = ''; statusSelect.value = '';
    loadBookings();
  });
}

async function init() {
  const user = await requireAdmin();
  state.isSuperadmin = user.role === 'superadmin';
  // Public endpoint - not /settings/admin. This page only needs the
  // currency for display, and /settings/admin is superadmin-only (it
  // exposes booking-rule internals, WhatsApp number, and CMS content
  // that branch admins shouldn't see). Currency alone is already in the
  // public settings payload, so no elevated access is needed here.
  try {
    const { data } = await adminApi.get('/settings');
    state.currency = data.currency || 'PKR';
  } catch { /* default currency stands */ }

  modal = initBookingModal({ currency: state.currency, onChange: loadBookings });

  await loadBranchesForFilter();
  wireFilters();
  await loadBookings();
}

document.addEventListener('DOMContentLoaded', init);
