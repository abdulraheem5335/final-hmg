import { requireAdmin } from '../admin-common.js';
import { adminApi, ApiRequestError } from '../admin-api.js';
import { escapeHtml } from '/js/format.js';

const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const state = { includeInactive: false };
let cache = [];

function row(b) {
  return `
    <tr>
      <td data-label="Name"><strong>${escapeHtml(b.name)}</strong><br><span style="color:var(--a-ink-soft); font-size:0.78rem;">${escapeHtml(b.address)}</span></td>
      <td data-label="City">${escapeHtml(b.city)}</td>
      <td data-label="Phone">${escapeHtml(b.phone || '—')}</td>
      <td data-label="Status"><span class="pill pill--${b.isActive ? 'active' : 'inactive'}">${b.isActive ? 'Active' : 'Deactivated'}</span></td>
      <td style="white-space:nowrap;">
        <button class="btn btn--outline btn--sm" data-edit="${b._id}">Edit</button>
        ${b.isActive ? `<button class="btn btn--danger btn--sm" data-deactivate="${b._id}">Deactivate</button>` : ''}
      </td>
    </tr>`;
}

async function load() {
  const tbody = document.querySelector('[data-branches-body]');
  tbody.innerHTML = '<tr><td colspan="5">Loading…</td></tr>';
  try {
    const { data } = await adminApi.get('/branches', { includeInactive: state.includeInactive ? 'true' : undefined });
    cache = data;
    tbody.innerHTML = data.length ? data.map(row).join('') : '<tr><td colspan="5"><div class="empty-state"><h4>No branches yet</h4><p>Add your first branch to get started.</p></div></td></tr>';
    tbody.querySelectorAll('[data-edit]').forEach((btn) => btn.addEventListener('click', () => openModal(btn.dataset.edit)));
    tbody.querySelectorAll('[data-deactivate]').forEach((btn) => btn.addEventListener('click', () => deactivate(btn.dataset.deactivate)));
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="5"><div class="alert alert--error">${err instanceof ApiRequestError ? err.message : 'Could not load branches.'}</div></td></tr>`;
  }
}

async function deactivate(id) {
  if (!confirm('Deactivate this branch? It will be hidden from the public site.')) return;
  try {
    await adminApi.del(`/branches/${id}`);
    load();
  } catch (err) {
    alert(err instanceof ApiRequestError ? err.message : 'Could not deactivate this branch.');
  }
}

// --- Opening hours editor -------------------------------------------------
function defaultHours() {
  return [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, isClosed: false, open: '10:00', close: '22:00' }));
}

function renderHoursRows(hours) {
  const container = document.querySelector('[data-hours-rows]');
  container.innerHTML = hours
    .map(
      (h) => `
    <div class="day-hours-row" data-day-row="${h.day}">
      <span>${DOW[h.day]}</span>
      <input type="time" data-hour-open value="${h.open}" ${h.isClosed ? 'disabled' : ''} />
      <input type="time" data-hour-close value="${h.close}" ${h.isClosed ? 'disabled' : ''} />
      <label class="field-check"><input type="checkbox" data-hour-closed ${h.isClosed ? 'checked' : ''} /></label>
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

// --- Modal form ---------------------------------------------------------
const overlay = () => document.querySelector('[data-branch-modal]');
const fields = {
  id: () => document.querySelector('[data-field-id]'),
  name: () => document.querySelector('[data-field-name]'),
  address: () => document.querySelector('[data-field-address]'),
  city: () => document.querySelector('[data-field-city]'),
  maps: () => document.querySelector('[data-field-maps]'),
  phone: () => document.querySelector('[data-field-phone]'),
  whatsapp: () => document.querySelector('[data-field-whatsapp]'),
  lat: () => document.querySelector('[data-field-lat]'),
  lng: () => document.querySelector('[data-field-lng]'),
  image: () => document.querySelector('[data-field-image]'),
  active: () => document.querySelector('[data-field-active]'),
  file: () => document.querySelector('[data-field-file]'),
};

async function handleFileSelect(e) {
  const file = e.target.files[0];
  if (!file) return;
  const status = document.querySelector('[data-upload-status]');
  const original = status.textContent;
  status.textContent = 'Uploading…';
  try {
    const { data } = await adminApi.uploadImage(file, 'branches');
    fields.image().value = data.url;
    status.textContent = 'Uploaded ✓';
  } catch (err) {
    status.textContent = err instanceof ApiRequestError ? err.message : 'Upload failed. Please try again.';
  } finally {
    setTimeout(() => { status.textContent = original; }, 3000);
    e.target.value = '';
  }
}

function clearForm() {
  fields.id().value = '';
  fields.name().value = '';
  fields.address().value = '';
  fields.city().value = 'Sargodha';
  fields.maps().value = '';
  fields.phone().value = '';
  fields.whatsapp().value = '';
  fields.lat().value = '';
  fields.lng().value = '';
  fields.image().value = '';
  fields.active().checked = true;
  fields.file().value = '';
  renderHoursRows(defaultHours());
  document.querySelector('[data-form-error]').style.display = 'none';
}

function openModal(id) {
  clearForm();
  overlay().querySelector('[data-modal-title]').textContent = id ? 'Edit Branch' : 'Add Branch';
  if (id) {
    const b = cache.find((x) => x._id === id);
    if (b) {
      fields.id().value = b._id;
      fields.name().value = b.name;
      fields.address().value = b.address;
      fields.city().value = b.city;
      fields.maps().value = b.googleMapsUrl || '';
      fields.phone().value = b.phone || '';
      fields.whatsapp().value = b.whatsapp || '';
      fields.lat().value = b.latitude ?? '';
      fields.lng().value = b.longitude ?? '';
      fields.image().value = b.image || '';
      fields.active().checked = b.isActive;
      renderHoursRows(b.openingHours && b.openingHours.length === 7 ? b.openingHours : defaultHours());
    }
  }
  overlay().classList.add('is-open');
}

function closeModal() {
  overlay().classList.remove('is-open');
}

async function saveBranch() {
  const errorEl = document.querySelector('[data-form-error]');
  errorEl.style.display = 'none';

  const id = fields.id().value;
  const payload = {
    name: fields.name().value.trim(),
    address: fields.address().value.trim(),
    city: fields.city().value.trim() || 'Sargodha',
    googleMapsUrl: fields.maps().value.trim(),
    phone: fields.phone().value.trim(),
    whatsapp: fields.whatsapp().value.trim(),
    image: fields.image().value.trim(),
    isActive: fields.active().checked,
    openingHours: collectHours(),
  };
  if (fields.lat().value) payload.latitude = Number(fields.lat().value);
  if (fields.lng().value) payload.longitude = Number(fields.lng().value);

  const saveBtn = document.querySelector('[data-save-branch]');
  saveBtn.disabled = true;
  try {
    if (id) await adminApi.patch(`/branches/${id}`, payload);
    else await adminApi.post('/branches', payload);
    closeModal();
    load();
  } catch (err) {
    if (err instanceof ApiRequestError && err.details) {
      errorEl.textContent = err.details.map((d) => d.message).join(' ');
    } else {
      errorEl.textContent = err instanceof ApiRequestError ? err.message : 'Could not save this branch.';
    }
    errorEl.style.display = 'block';
  } finally {
    saveBtn.disabled = false;
  }
}

function wire() {
  document.querySelector('[data-add-branch]').addEventListener('click', () => openModal(null));
  document.querySelector('[data-save-branch]').addEventListener('click', saveBranch);
  document.querySelectorAll('[data-modal-close]').forEach((b) => b.addEventListener('click', closeModal));
  overlay().addEventListener('click', (e) => { if (e.target === overlay()) closeModal(); });
  document.querySelector('[data-include-inactive]').addEventListener('change', (e) => { state.includeInactive = e.target.checked; load(); });
  fields.file().addEventListener('change', handleFileSelect);
}

async function init() {
  await requireAdmin({ allowRoles: ['superadmin'] });
  wire();
  await load();
}

document.addEventListener('DOMContentLoaded', init);
