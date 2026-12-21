import { requireAdmin } from '../admin-common.js';
import { adminApi, ApiRequestError } from '../admin-api.js';

const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Mirrors server/src/controllers/branch.controller.js's
// BRANCH_ADMIN_EDITABLE_FIELDS - keep the payload built in save() below in
// sync with that list. Sending any field outside it (name, address,
// isActive, ...) gets the whole PATCH rejected server-side for a
// non-superadmin, by design.

let branchId = null;

function renderHoursRows(hours) {
  const container = document.querySelector('[data-hours-rows]');
  container.innerHTML = hours
    .map(
      (h) => `
    <div class="day-hours-row" data-day-row="${h.day}">
      <span>${DOW[h.day]}</span>
      <input type="time" aria-label="${DOW[h.day]} opens" data-hour-open value="${h.open}" ${h.isClosed ? 'disabled' : ''} />
      <input type="time" aria-label="${DOW[h.day]} closes" data-hour-close value="${h.close}" ${h.isClosed ? 'disabled' : ''} />
      <label class="field-check"><input type="checkbox" data-hour-closed ${h.isClosed ? 'checked' : ''} /> Closed</label>
    </div>`
    )
    .join('');

  container.querySelectorAll('[data-hour-closed]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const rowEl = cb.closest('[data-day-row]');
      rowEl.querySelector('[data-hour-open]').disabled = cb.checked;
      rowEl.querySelector('[data-hour-close]').disabled = cb.checked;
    });
  });
}

function collectHours() {
  return Array.from(document.querySelectorAll('[data-hours-rows] [data-day-row]')).map((rowEl) => ({
    day: Number(rowEl.dataset.dayRow),
    isClosed: rowEl.querySelector('[data-hour-closed]').checked,
    open: rowEl.querySelector('[data-hour-open]').value || '10:00',
    close: rowEl.querySelector('[data-hour-close]').value || '22:00',
  }));
}

async function load(branch) {
  document.querySelector('[data-branch-name]').textContent = branch.name;
  document.querySelector('[data-field-name-readonly]').value = branch.name;
  document.querySelector('[data-field-address-readonly]').value = branch.address;
  document.querySelector('[data-field-phone]').value = branch.phone || '';
  document.querySelector('[data-field-whatsapp]').value = branch.whatsapp || '';
  renderHoursRows(branch.openingHours && branch.openingHours.length === 7 ? branch.openingHours : DOW.map((_, day) => ({ day, isClosed: false, open: '10:00', close: '22:00' })));

  document.querySelector('[data-loading]').style.display = 'none';
  document.querySelector('[data-branch-form]').style.display = 'block';
}

async function save() {
  const errorEl = document.querySelector('[data-form-error]');
  const successEl = document.querySelector('[data-form-success]');
  errorEl.style.display = 'none';
  successEl.style.display = 'none';

  const payload = {
    phone: document.querySelector('[data-field-phone]').value.trim(),
    whatsapp: document.querySelector('[data-field-whatsapp]').value.trim(),
    openingHours: collectHours(),
  };

  const saveBtn = document.querySelector('[data-save-branch]');
  saveBtn.disabled = true;
  try {
    await adminApi.patch(`/branches/${branchId}`, payload);
    successEl.textContent = 'Saved.';
    successEl.style.display = 'block';
  } catch (err) {
    if (err instanceof ApiRequestError && err.details) {
      errorEl.textContent = err.details.map((d) => d.message).join(' ');
    } else {
      errorEl.textContent = err instanceof ApiRequestError ? err.message : 'Could not save your branch settings.';
    }
    errorEl.style.display = 'block';
  } finally {
    saveBtn.disabled = false;
  }
}

async function init() {
  // Only meaningful for a branch-scoped account - a superadmin has no
  // single "own branch" and manages every branch from branches.html
  // instead, so this page isn't in their nav and redirects them away
  // if they land on it directly (e.g. an old bookmark).
  const user = await requireAdmin({ allowRoles: ['admin', 'staff'] });

  if (!user.branch) {
    document.querySelector('[data-loading]').innerHTML =
      '<div class="alert alert--error">Your account has no branch attached. Contact HMG head office to get this fixed.</div>';
    return;
  }

  branchId = user.branch.id;

  try {
    const { data: branch } = await adminApi.get(`/branches/${branchId}`);
    await load(branch);
  } catch (err) {
    document.querySelector('[data-loading]').innerHTML =
      `<div class="alert alert--error">${err instanceof ApiRequestError ? err.message : 'Could not load your branch.'}</div>`;
    return;
  }

  document.querySelector('[data-save-branch]').addEventListener('click', save);
}

document.addEventListener('DOMContentLoaded', init);
