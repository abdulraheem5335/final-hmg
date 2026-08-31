import { requireAdmin } from '../admin-common.js';
import { adminApi, ApiRequestError } from '../admin-api.js';
import { escapeHtml } from '/js/format.js';

const state = { category: '', includeInactive: false };
let cache = [];

function card(g) {
  return `
    <div class="gallery-card">
      <div class="gallery-card__img" style="background-image:url('${escapeHtml(g.imageUrl)}')"></div>
      <div class="gallery-card__body">
        <div style="font-size:0.82rem; font-weight:600;">${escapeHtml(g.category)}</div>
        <div style="font-size:0.78rem; color:var(--a-ink-soft);">${escapeHtml(g.altText)}</div>
        <span class="pill pill--${g.isActive ? 'active' : 'inactive'}" style="margin-top:8px;">${g.isActive ? 'Visible' : 'Hidden'}</span>
        <div class="gallery-card__actions">
          <button class="btn btn--outline btn--sm" data-edit="${g._id}">Edit</button>
          <button class="btn btn--danger btn--sm" data-delete="${g._id}">Delete</button>
        </div>
      </div>
    </div>`;
}

async function load() {
  const grid = document.querySelector('[data-gallery-grid]');
  grid.innerHTML = '<p>Loading…</p>';
  try {
    const { data } = await adminApi.get('/gallery', {
      category: state.category || undefined,
      includeInactive: state.includeInactive ? 'true' : undefined,
    });
    cache = data;
    grid.innerHTML = data.length ? data.map(card).join('') : '<div class="empty-state"><h4>No images yet</h4><p>Add your first gallery image.</p></div>';
    grid.querySelectorAll('[data-edit]').forEach((btn) => btn.addEventListener('click', () => openModal(btn.dataset.edit)));
    grid.querySelectorAll('[data-delete]').forEach((btn) => btn.addEventListener('click', () => remove(btn.dataset.delete)));
  } catch (err) {
    grid.innerHTML = `<div class="alert alert--error">${err instanceof ApiRequestError ? err.message : 'Could not load gallery.'}</div>`;
  }
}

async function remove(id) {
  if (!confirm('Delete this image from the gallery?')) return;
  try {
    await adminApi.del(`/gallery/${id}`);
    load();
  } catch (err) {
    alert(err instanceof ApiRequestError ? err.message : 'Could not delete this image.');
  }
}

const overlay = () => document.querySelector('[data-gallery-modal]');
const fields = {
  id: () => document.querySelector('[data-field-id]'),
  url: () => document.querySelector('[data-field-url]'),
  alt: () => document.querySelector('[data-field-alt]'),
  category: () => document.querySelector('[data-field-category]'),
  order: () => document.querySelector('[data-field-order]'),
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
    const { data } = await adminApi.uploadImage(file, 'gallery');
    fields.url().value = data.url;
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
  fields.url().value = '';
  fields.alt().value = '';
  fields.category().value = 'Hair';
  fields.order().value = '0';
  fields.active().checked = true;
  fields.file().value = '';
  document.querySelector('[data-form-error]').style.display = 'none';
}

function openModal(id) {
  clearForm();
  overlay().querySelector('[data-modal-title]').textContent = id ? 'Edit Image' : 'Add Image';
  if (id) {
    const g = cache.find((x) => x._id === id);
    if (g) {
      fields.id().value = g._id;
      fields.url().value = g.imageUrl;
      fields.alt().value = g.altText;
      fields.category().value = g.category;
      fields.order().value = g.order;
      fields.active().checked = g.isActive;
    }
  }
  overlay().classList.add('is-open');
}
function closeModal() { overlay().classList.remove('is-open'); }

async function save() {
  const errorEl = document.querySelector('[data-form-error]');
  errorEl.style.display = 'none';
  const id = fields.id().value;
  const payload = {
    imageUrl: fields.url().value.trim(),
    altText: fields.alt().value.trim(),
    category: fields.category().value,
    order: Number(fields.order().value) || 0,
    isActive: fields.active().checked,
  };
  const btn = document.querySelector('[data-save-image]');
  btn.disabled = true;
  try {
    if (id) await adminApi.patch(`/gallery/${id}`, payload);
    else await adminApi.post('/gallery', payload);
    closeModal();
    load();
  } catch (err) {
    errorEl.textContent = err instanceof ApiRequestError ? (err.details ? err.details.map((d) => d.message).join(' ') : err.message) : 'Could not save this image.';
    errorEl.style.display = 'block';
  } finally {
    btn.disabled = false;
  }
}

function wire() {
  document.querySelector('[data-add-image]').addEventListener('click', () => openModal(null));
  document.querySelector('[data-save-image]').addEventListener('click', save);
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
