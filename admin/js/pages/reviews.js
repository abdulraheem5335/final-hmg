import { requireAdmin } from '../admin-common.js';
import { adminApi, ApiRequestError } from '../admin-api.js';
import { escapeHtml } from '/js/format.js';

let cache = [];

function row(r) {
  return `
    <tr>
      <td data-label="Customer">${escapeHtml(r.customerName)}</td>
      <td data-label="Rating">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</td>
      <td data-label="Review" style="max-width:320px;">${escapeHtml(r.reviewText)}</td>
      <td data-label="Date">${new Date(r.date).toLocaleDateString('en-GB')}</td>
      <td data-label="Status"><span class="pill pill--${r.isApproved ? 'active' : 'pending'}">${r.isApproved ? 'Approved' : 'Pending'}</span></td>
      <td style="white-space:nowrap;">
        <button class="btn btn--outline btn--sm" data-edit="${r._id}">Edit</button>
        <button class="btn btn--danger btn--sm" data-delete="${r._id}">Delete</button>
      </td>
    </tr>`;
}

async function load() {
  const tbody = document.querySelector('[data-reviews-body]');
  tbody.innerHTML = '<tr><td colspan="6">Loading…</td></tr>';
  try {
    const { data } = await adminApi.get('/reviews', { includeUnapproved: 'true' });
    cache = data;
    tbody.innerHTML = data.length ? data.map(row).join('') : '<tr><td colspan="6"><div class="empty-state"><h4>No reviews yet</h4><p>Add a review your customer has actually given you.</p></div></td></tr>';
    tbody.querySelectorAll('[data-edit]').forEach((btn) => btn.addEventListener('click', () => openModal(btn.dataset.edit)));
    tbody.querySelectorAll('[data-delete]').forEach((btn) => btn.addEventListener('click', () => remove(btn.dataset.delete)));
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6"><div class="alert alert--error">${err instanceof ApiRequestError ? err.message : 'Could not load reviews.'}</div></td></tr>`;
  }
}

async function remove(id) {
  if (!confirm('Delete this review?')) return;
  try {
    await adminApi.del(`/reviews/${id}`);
    load();
  } catch (err) {
    alert(err instanceof ApiRequestError ? err.message : 'Could not delete this review.');
  }
}

const overlay = () => document.querySelector('[data-review-modal]');
const fields = {
  id: () => document.querySelector('[data-field-id]'),
  name: () => document.querySelector('[data-field-name]'),
  rating: () => document.querySelector('[data-field-rating]'),
  text: () => document.querySelector('[data-field-text]'),
  approved: () => document.querySelector('[data-field-approved]'),
};

function clearForm() {
  fields.id().value = '';
  fields.name().value = '';
  fields.rating().value = '5';
  fields.text().value = '';
  fields.approved().checked = false;
  document.querySelector('[data-form-error]').style.display = 'none';
}

function openModal(id) {
  clearForm();
  overlay().querySelector('[data-modal-title]').textContent = id ? 'Edit Review' : 'Add Review';
  if (id) {
    const r = cache.find((x) => x._id === id);
    if (r) {
      fields.id().value = r._id;
      fields.name().value = r.customerName;
      fields.rating().value = String(r.rating);
      fields.text().value = r.reviewText;
      fields.approved().checked = r.isApproved;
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
    customerName: fields.name().value.trim(),
    rating: Number(fields.rating().value),
    reviewText: fields.text().value.trim(),
    isApproved: fields.approved().checked,
  };
  const btn = document.querySelector('[data-save-review]');
  btn.disabled = true;
  try {
    if (id) await adminApi.patch(`/reviews/${id}`, payload);
    else await adminApi.post('/reviews', payload);
    closeModal();
    load();
  } catch (err) {
    errorEl.textContent = err instanceof ApiRequestError ? (err.details ? err.details.map((d) => d.message).join(' ') : err.message) : 'Could not save this review.';
    errorEl.style.display = 'block';
  } finally {
    btn.disabled = false;
  }
}

function wire() {
  document.querySelector('[data-add-review]').addEventListener('click', () => openModal(null));
  document.querySelector('[data-save-review]').addEventListener('click', save);
  document.querySelectorAll('[data-modal-close]').forEach((b) => b.addEventListener('click', closeModal));
  overlay().addEventListener('click', (e) => { if (e.target === overlay()) closeModal(); });
}

async function init() {
  await requireAdmin({ allowRoles: ['superadmin'] });
  wire();
  await load();
}

document.addEventListener('DOMContentLoaded', init);
