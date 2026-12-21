import { adminApi, ApiRequestError } from './admin-api.js';
import { shortBranch } from './admin-common.js';
import { initDialog, openDialog } from './dialog.js';
import { formatPrice, friendlyTime, friendlyDate, escapeHtml } from '/js/format.js';

export const STATUS_LABELS = { pending: 'Pending', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled', no_show: 'No-show' };
const SOURCE_LABELS = { website: 'Website', whatsapp: 'WhatsApp', phone: 'Phone', admin: 'Admin' };
const VALID_TRANSITIONS = {
  pending: ['confirmed', 'cancelled', 'no_show'],
  confirmed: ['completed', 'cancelled', 'no_show'],
  completed: [],
  cancelled: ['pending'],
  no_show: ['pending'],
};

let currency = 'PKR';

/** A number to tap and call. */
export function phoneLink(phone) {
  return `<a href="tel:${String(phone).replace(/[^+\d]/g, '')}">${escapeHtml(phone)}</a>`;
}

function renderBookingDetail(b) {
  const allowed = VALID_TRANSITIONS[b.status] || [];
  const actionBtn = (status, label, variant = 'outline') =>
    allowed.includes(status) ? `<button type="button" class="btn btn--${variant}" data-set-status="${status}">${label}</button>` : '';

  const canReschedule = allowed.includes('confirmed') || allowed.includes('completed');

  return `
    <div class="booking-top">
      <p class="when"><span>${friendlyDate(b.date)}</span> <span>${friendlyTime(b.startTime)} – ${friendlyTime(b.endTime)}</span></p>
      <span class="pill pill--${b.status}">${STATUS_LABELS[b.status]}</span>
    </div>
    <dl class="facts">
      <div><dt>Customer</dt><dd><strong>${escapeHtml(b.customer.name)}</strong>${phoneLink(b.customer.phone)}${b.customer.email ? `<br>${escapeHtml(b.customer.email)}` : ''}</dd></div>
      <div><dt>Branch</dt><dd>${b.branch ? escapeHtml(shortBranch(b.branch.name)) : '—'}</dd></div>
      <div><dt>Booked Through</dt><dd>${SOURCE_LABELS[b.source] || escapeHtml(b.source)}</dd></div>
    </dl>
    ${b.notes ? `<div class="note"><h3>Notes</h3><p>${escapeHtml(b.notes)}</p></div>` : ''}
    ${b.cancelReason ? `<div class="note"><h3>Cancellation Reason</h3><p>${escapeHtml(b.cancelReason)}</p></div>` : ''}
    <h3>Services</h3>
    <div class="lines">
      ${b.services.map((s) => `<div><span>${escapeHtml(s.name)}</span><span>${formatPrice(s.price, currency)}</span></div>`).join('')}
      <div class="lines__total"><span>Total</span><span>${formatPrice(b.totalPrice, currency)}</span></div>
    </div>

    <div class="actions">
      ${actionBtn('confirmed', 'Confirm', 'primary')}
      ${actionBtn('completed', 'Mark Completed', 'primary')}
      ${canReschedule ? '<button type="button" class="btn btn--outline" data-toggle-reschedule aria-expanded="false">Reschedule</button>' : ''}
      ${actionBtn('no_show', 'Mark No-show')}
      ${actionBtn('cancelled', 'Cancel Booking', 'danger')}
    </div>

    <div data-cancel-form class="action-form" style="display:none;">
      <div class="field">
        <label for="f-cancel-reason">Reason for cancellation (optional)</label>
        <textarea id="f-cancel-reason" data-cancel-reason placeholder="e.g. Customer requested cancellation"></textarea>
      </div>
      <button type="button" class="btn btn--danger" data-confirm-cancel>Confirm Cancellation</button>
    </div>

    <div data-reschedule-form class="action-form" style="display:none;">
      <div class="form-row">
        <div class="field"><label for="f-new-date">New Date</label><input id="f-new-date" type="date" data-reschedule-date value="${b.date}" /></div>
        <div class="field"><label for="f-new-time">New Time</label><input id="f-new-time" type="time" data-reschedule-time value="${b.startTime}" /></div>
      </div>
      <button type="button" class="btn btn--primary" data-confirm-reschedule>Save New Time</button>
    </div>

    <div data-action-error class="alert alert--error" role="alert" style="display:none; margin:20px 0 0;"></div>
  `;
}

/**
 * Wires up a booking-detail modal that already exists in the page's HTML
 * (a <dialog> matching `[data-booking-modal]` with `[data-modal-title]`
 * and `[data-modal-body]` inside it - see index.html / bookings.html / calendar.html).
 *
 * @param {object} opts
 * @param {() => void} [opts.onChange] - called after any successful status/reschedule update, so the host page can refresh its list.
 * @param {string} [opts.currency]
 */
export function initBookingModal({ onChange, currency: cur } = {}) {
  if (cur) currency = cur;
  const overlay = document.querySelector('[data-booking-modal]');
  if (!overlay) return { open: async () => {} };

  initDialog(overlay);

  async function open(id) {
    const body = overlay.querySelector('[data-modal-body]');
    overlay.querySelector('[data-modal-title]').textContent = 'Loading…';
    body.innerHTML = '<p>Loading booking…</p>';
    openDialog(overlay);

    try {
      const { data: b } = await adminApi.get(`/bookings/${id}`);
      overlay.querySelector('[data-modal-title]').textContent = b.bookingNumber;
      body.innerHTML = renderBookingDetail(b);
      wireActions(b);
      // The button just pressed is gone after an update, so keep focus in the pop-up.
      if (!overlay.contains(document.activeElement)) overlay.focus();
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
          overlay.querySelector('[data-cancel-reason]').focus();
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
        const willOpen = form.style.display === 'none';
        form.style.display = willOpen ? 'block' : 'none';
        toggleReschedule.setAttribute('aria-expanded', String(willOpen));
        if (willOpen) form.querySelector('input').focus();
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

  return { open };
}
