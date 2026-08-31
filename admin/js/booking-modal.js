import { adminApi, ApiRequestError } from './admin-api.js';
import { formatPrice, friendlyTime, friendlyDate, escapeHtml } from '/js/format.js';

export const STATUS_LABELS = { pending: 'Pending', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled', no_show: 'No-show' };
const VALID_TRANSITIONS = {
  pending: ['confirmed', 'cancelled', 'no_show'],
  confirmed: ['completed', 'cancelled', 'no_show'],
  completed: [],
  cancelled: ['pending'],
  no_show: ['pending'],
};

let currency = 'PKR';

function renderBookingDetail(b) {
  const allowed = VALID_TRANSITIONS[b.status] || [];
  const actionBtn = (status, label, variant = 'outline') =>
    allowed.includes(status) ? `<button class="btn btn--${variant} btn--sm" data-set-status="${status}">${label}</button>` : '';

  return `
    <div style="margin-bottom:18px;">
      <span class="pill pill--${b.status}">${STATUS_LABELS[b.status]}</span>
    </div>
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:14px; font-size:0.86rem; margin-bottom:20px;">
      <div><strong>Customer</strong><br>${escapeHtml(b.customer.name)}<br>${escapeHtml(b.customer.phone)}${b.customer.email ? `<br>${escapeHtml(b.customer.email)}` : ''}</div>
      <div><strong>Branch</strong><br>${b.branch ? escapeHtml(b.branch.name) : '—'}</div>
      <div><strong>Date &amp; Time</strong><br>${friendlyDate(b.date)}, ${friendlyTime(b.startTime)} – ${friendlyTime(b.endTime)}</div>
      <div><strong>Source</strong><br>${b.source}</div>
    </div>
    <div style="margin-bottom:20px;">
      <strong style="font-size:0.86rem;">Services</strong>
      ${b.services.map((s) => `<div style="display:flex; justify-content:space-between; padding:6px 0; border-bottom:1px solid var(--a-line); font-size:0.86rem;"><span>${escapeHtml(s.name)}</span><span>${formatPrice(s.price, currency)}</span></div>`).join('')}
      <div style="display:flex; justify-content:space-between; padding-top:8px; font-weight:700;"><span>Total</span><span>${formatPrice(b.totalPrice, currency)}</span></div>
    </div>
    ${b.notes ? `<div style="margin-bottom:20px; font-size:0.86rem;"><strong>Notes</strong><p style="margin-top:4px;">${escapeHtml(b.notes)}</p></div>` : ''}
    ${b.cancelReason ? `<div style="margin-bottom:20px; font-size:0.86rem;"><strong>Cancellation reason</strong><p style="margin-top:4px;">${escapeHtml(b.cancelReason)}</p></div>` : ''}

    <div data-action-error class="alert alert--error" style="display:none;"></div>

    <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:16px;">
      ${actionBtn('confirmed', 'Confirm', 'primary')}
      ${actionBtn('completed', 'Mark Completed', 'primary')}
      ${actionBtn('no_show', 'Mark No-show')}
      ${actionBtn('cancelled', 'Cancel Booking', 'danger')}
      ${allowed.includes('confirmed') || allowed.includes('completed') ? `<button class="btn btn--outline btn--sm" data-toggle-reschedule>Reschedule</button>` : ''}
    </div>

    <div data-cancel-form style="display:none; margin-bottom:16px;">
      <div class="field">
        <label>Reason for cancellation (optional)</label>
        <textarea data-cancel-reason placeholder="e.g. Customer requested cancellation"></textarea>
      </div>
      <button class="btn btn--danger btn--sm" data-confirm-cancel style="margin-top:8px;">Confirm Cancellation</button>
    </div>

    <div data-reschedule-form style="display:none;">
      <div class="form-row">
        <div class="field"><label>New Date</label><input type="date" data-reschedule-date value="${b.date}" /></div>
        <div class="field"><label>New Time (24h)</label><input type="time" data-reschedule-time value="${b.startTime}" /></div>
      </div>
      <button class="btn btn--primary btn--sm" data-confirm-reschedule>Save New Time</button>
    </div>
  `;
}

/**
 * Wires up a booking-detail modal that already exists in the page's HTML
 * (an overlay matching `[data-booking-modal]` with `[data-modal-title]`
 * and `[data-modal-body]` inside it - see bookings.html / calendar.html).
 *
 * @param {object} opts
 * @param {() => void} [opts.onChange] - called after any successful status/reschedule update, so the host page can refresh its list.
 * @param {string} [opts.currency]
 */
export function initBookingModal({ onChange, currency: cur } = {}) {
  if (cur) currency = cur;
  const overlay = document.querySelector('[data-booking-modal]');
  if (!overlay) return { open: async () => {} };

  document.querySelector('[data-modal-close]').addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

  function close() {
    overlay.classList.remove('is-open');
  }

  async function open(id) {
    const body = overlay.querySelector('[data-modal-body]');
    overlay.querySelector('[data-modal-title]').textContent = 'Loading…';
    body.innerHTML = '<p>Loading booking…</p>';
    overlay.classList.add('is-open');

    try {
      const { data: b } = await adminApi.get(`/bookings/${id}`);
      overlay.querySelector('[data-modal-title]').textContent = b.bookingNumber;
      body.innerHTML = renderBookingDetail(b);
      wireActions(b);
    } catch (err) {
      body.innerHTML = `<div class="alert alert--error">${err instanceof ApiRequestError ? err.message : 'Could not load this booking.'}</div>`;
    }
  }

  function wireActions(b) {
    const errorEl = overlay.querySelector('[data-action-error]');
    const showActionError = (msg) => { errorEl.textContent = msg; errorEl.style.display = 'block'; };

    overlay.querySelectorAll('[data-set-status]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const status = btn.dataset.setStatus;
        if (status === 'cancelled') {
          overlay.querySelector('[data-cancel-form]').style.display = 'block';
          return;
        }
        if (!confirm(`Mark this booking as "${STATUS_LABELS[status]}"?`)) return;
        btn.disabled = true;
        try {
          await adminApi.patch(`/bookings/${b._id}`, { status });
          await open(b._id);
          if (onChange) onChange();
        } catch (err) {
          showActionError(err instanceof ApiRequestError ? err.message : 'Could not update this booking.');
          btn.disabled = false;
        }
      });
    });

    const confirmCancelBtn = overlay.querySelector('[data-confirm-cancel]');
    if (confirmCancelBtn) {
      confirmCancelBtn.addEventListener('click', async () => {
        const reason = overlay.querySelector('[data-cancel-reason]').value.trim();
        confirmCancelBtn.disabled = true;
        try {
          await adminApi.patch(`/bookings/${b._id}`, { status: 'cancelled', cancelReason: reason });
          await open(b._id);
          if (onChange) onChange();
        } catch (err) {
          showActionError(err instanceof ApiRequestError ? err.message : 'Could not cancel this booking.');
          confirmCancelBtn.disabled = false;
        }
      });
    }

    const toggleReschedule = overlay.querySelector('[data-toggle-reschedule]');
    if (toggleReschedule) {
      toggleReschedule.addEventListener('click', () => {
        const form = overlay.querySelector('[data-reschedule-form]');
        form.style.display = form.style.display === 'none' ? 'block' : 'none';
      });
    }

    const confirmReschedule = overlay.querySelector('[data-confirm-reschedule]');
    if (confirmReschedule) {
      confirmReschedule.addEventListener('click', async () => {
        const date = overlay.querySelector('[data-reschedule-date]').value;
        const startTime = overlay.querySelector('[data-reschedule-time]').value;
        if (!date || !startTime) { showActionError('Please choose both a date and a time.'); return; }
        confirmReschedule.disabled = true;
        try {
          await adminApi.patch(`/bookings/${b._id}/reschedule`, { date, startTime });
          await open(b._id);
          if (onChange) onChange();
        } catch (err) {
          showActionError(err instanceof ApiRequestError ? err.message : 'Could not reschedule this booking.');
          confirmReschedule.disabled = false;
        }
      });
    }
  }

  return { open, close };
}
