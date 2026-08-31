import { requireAdmin } from '../admin-common.js';
import { adminApi, ApiRequestError } from '../admin-api.js';
import { formatPrice, escapeHtml } from '/js/format.js';

const state = { category: '', includeInactive: false };

function row(s) {
  return `
    <tr>
      <td data-label="Name"><strong>${escapeHtml(s.name)}</strong></td>
      <td data-label="Category">${escapeHtml(s.category)}</td>
      <td data-label="Price" class="num">${formatPrice(s.price)}</td>
      <td data-label="Duration" class="num">${s.duration} min</td>
      <td data-label="Status"><span class="pill pill--${s.isActive ? 'active' : 'inactive'}">${s.isActive ? 'Active' : 'Deactivated'}</span></td>
      <td style="white-space:nowrap;">
        <button class="btn btn--outline btn--sm" data-edit="${s._id}">Edit</button>
        ${s.isActive ? `<button class="btn btn--danger btn--sm" data-deactivate="${s._id}">Deactivate</button>` : ''}
      </td>
    </tr>`;
}

let cache = [];

async function load() {
  const tbody = document.querySelector('[data-services-body]');
  tbody.innerHTML = '<tr><td colspan="6">Loading…</td></tr>';
  try {
    const { data } = await adminApi.get('/services', {
      category: state.category || undefined,
      includeInactive: state.includeInactive ? 'true' : undefined,
    });
    cache = data;
    tbody.innerHTML = data.length ? data.map(row).join('') : '<tr><td colspan="6"><div class="empty-state"><h4>No services yet</h4><p>Add your first service to get started.</p></div></td></tr>';
    tbody.querySelectorAll('[data-edit]').forEach((btn) => btn.addEventListener('click', () => openModal(btn.dataset.edit)));
    tbody.querySelectorAll('[data-deactivate]').forEach((btn) => btn.addEventListener('click', () => deactivate(btn.dataset.deactivate)));
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6"><div class="alert alert--error">${err instanceof ApiRequestError ? err.message : 'Could not load services.'}</div></td></tr>`;
  }
}

async function deactivate(id) {
  if (!confirm('Deactivate this service? It will be hidden from the public site but kept in booking history.')) return;
  try {
    await adminApi.del(`/services/${id}`);
    load();
  } catch (err) {
    alert(err instanceof ApiRequestError ? err.message : 'Could not deactivate this service.');
  }
}

// --- Modal form ---------------------------------------------------------
const overlay = () => document.querySelector('[data-service-modal]');
const fields = {
  id: () => document.querySelector('[data-field-id]'),
  name: () => document.querySelector('[data-field-name]'),
  category: () => document.querySelector('[data-field-category]'),
  sortOrder: () => document.querySelector('[data-field-sortorder]'),
  price: () => document.querySelector('[data-field-price]'),
  duration: () => document.querySelector('[data-field-duration]'),
  description: () => document.querySelector('[data-field-description]'),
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
    const { data } = await adminApi.uploadImage(file, 'services');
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
  fields.category().value = 'Hair';
  fields.sortOrder().value = '0';
  fields.price().value = '';
  fields.duration().value = '';
  fields.description().value = '';
  fields.image().value = '';
  fields.active().checked = true;
  fields.file().value = '';
  document.querySelector('[data-form-error]').style.display = 'none';
  document.querySelectorAll('[data-service-form] .field-error').forEach((e) => (e.textContent = ''));
}

function openModal(id) {
  clearForm();
  overlay().querySelector('[data-modal-title]').textContent = id ? 'Edit Service' : 'Add Service';
  if (id) {
    const s = cache.find((x) => x._id === id);
    if (s) {
      fields.id().value = s._id;
      fields.name().value = s.name;
      fields.category().value = s.category;
      fields.sortOrder().value = s.sortOrder;
      fields.price().value = s.price;
      fields.duration().value = s.duration;
      fields.description().value = s.description || '';
      fields.image().value = s.image || '';
      fields.active().checked = s.isActive;
    }
  }
  overlay().classList.add('is-open');
}

function closeModal() {
  overlay().classList.remove('is-open');
}

async function saveService() {
  const errorEl = document.querySelector('[data-form-error]');
  errorEl.style.display = 'none';

  const id = fields.id().value;
  const payload = {
    name: fields.name().value.trim(),
    category: fields.category().value,
    sortOrder: Number(fields.sortOrder().value) || 0,
    price: Number(fields.price().value),
    duration: Number(fields.duration().value),
    description: fields.description().value.trim(),
    image: fields.image().value.trim(),
    isActive: fields.active().checked,
  };

  const saveBtn = document.querySelector('[data-save-service]');
  saveBtn.disabled = true;
  try {
    if (id) await adminApi.patch(`/services/${id}`, payload);
    else await adminApi.post('/services', payload);
    closeModal();
    load();
  } catch (err) {
    if (err instanceof ApiRequestError && err.details) {
      errorEl.textContent = err.details.map((d) => d.message).join(' ');
    } else {
      errorEl.textContent = err instanceof ApiRequestError ? err.message : 'Could not save this service.';
    }
    errorEl.style.display = 'block';
  } finally {
    saveBtn.disabled = false;
  }
}

function wire() {
  document.querySelector('[data-add-service]').addEventListener('click', () => openModal(null));
  document.querySelector('[data-save-service]').addEventListener('click', saveService);
  document.querySelectorAll('[data-modal-close]').forEach((b) => b.addEventListener('click', closeModal));
  overlay().addEventListener('click', (e) => { if (e.target === overlay()) closeModal(); });

  document.querySelector('[data-filter-category]').addEventListener('change', (e) => { state.category = e.target.value; load(); });
  document.querySelector('[data-include-inactive]').addEventListener('change', (e) => { state.includeInactive = e.target.checked; load(); });
  fields.file().addEventListener('change', handleFileSelect);
}

async function init() {
  await requireAdmin({ allowRoles: ['superadmin'] });
  wire();
  await load();
}

document.addEventListener('DOMContentLoaded', init);
