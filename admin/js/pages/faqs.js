import { requireAdmin } from '../admin-common.js';
import { adminApi, ApiRequestError } from '../admin-api.js';
import { escapeHtml } from '/js/format.js';

let cache = [];

function row(f) {
  return `
    <tr>
      <td data-label="Order">${f.order}</td>
      <td data-label="Question">${escapeHtml(f.question)}</td>
      <td data-label="Status"><span class="pill pill--${f.isActive ? 'active' : 'inactive'}">${f.isActive ? 'Active' : 'Hidden'}</span></td>
      <td style="white-space:nowrap;">
        <button class="btn btn--outline btn--sm" data-edit="${f._id}">Edit</button>
        <button class="btn btn--danger btn--sm" data-delete="${f._id}">Delete</button>
      </td>
    </tr>`;
}

async function load() {
  const tbody = document.querySelector('[data-faqs-body]');
  tbody.innerHTML = '<tr><td colspan="4">Loading…</td></tr>';
  try {
    const { data } = await adminApi.get('/faqs', { includeInactive: 'true' });
    cache = data;
    tbody.innerHTML = data.length ? data.map(row).join('') : '<tr><td colspan="4"><div class="empty-state"><h4>No FAQs yet</h4><p>Add your first frequently asked question.</p></div></td></tr>';
    tbody.querySelectorAll('[data-edit]').forEach((btn) => btn.addEventListener('click', () => openModal(btn.dataset.edit)));
    tbody.querySelectorAll('[data-delete]').forEach((btn) => btn.addEventListener('click', () => remove(btn.dataset.delete)));
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="4"><div class="alert alert--error">${err instanceof ApiRequestError ? err.message : 'Could not load FAQs.'}</div></td></tr>`;
  }
}

async function remove(id) {
  if (!confirm('Delete this FAQ?')) return;
  try {
    await adminApi.del(`/faqs/${id}`);
    load();
  } catch (err) {
    alert(err instanceof ApiRequestError ? err.message : 'Could not delete this FAQ.');
  }
}

const overlay = () => document.querySelector('[data-faq-modal]');
const fields = {
  id: () => document.querySelector('[data-field-id]'),
  question: () => document.querySelector('[data-field-question]'),
  answer: () => document.querySelector('[data-field-answer]'),
  order: () => document.querySelector('[data-field-order]'),
  active: () => document.querySelector('[data-field-active]'),
};

function clearForm() {
  fields.id().value = '';
  fields.question().value = '';
  fields.answer().value = '';
  fields.order().value = '0';
  fields.active().checked = true;
  document.querySelector('[data-form-error]').style.display = 'none';
}

function openModal(id) {
  clearForm();
  overlay().querySelector('[data-modal-title]').textContent = id ? 'Edit FAQ' : 'Add FAQ';
  if (id) {
    const f = cache.find((x) => x._id === id);
    if (f) {
      fields.id().value = f._id;
      fields.question().value = f.question;
      fields.answer().value = f.answer;
      fields.order().value = f.order;
      fields.active().checked = f.isActive;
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
    question: fields.question().value.trim(),
    answer: fields.answer().value.trim(),
    order: Number(fields.order().value) || 0,
    isActive: fields.active().checked,
  };
  const btn = document.querySelector('[data-save-faq]');
  btn.disabled = true;
  try {
    if (id) await adminApi.patch(`/faqs/${id}`, payload);
    else await adminApi.post('/faqs', payload);
    closeModal();
    load();
  } catch (err) {
    errorEl.textContent = err instanceof ApiRequestError ? (err.details ? err.details.map((d) => d.message).join(' ') : err.message) : 'Could not save this FAQ.';
    errorEl.style.display = 'block';
  } finally {
    btn.disabled = false;
  }
}

function wire() {
  document.querySelector('[data-add-faq]').addEventListener('click', () => openModal(null));
  document.querySelector('[data-save-faq]').addEventListener('click', save);
  document.querySelectorAll('[data-modal-close]').forEach((b) => b.addEventListener('click', closeModal));
  overlay().addEventListener('click', (e) => { if (e.target === overlay()) closeModal(); });
}

async function init() {
  await requireAdmin({ allowRoles: ['superadmin'] });
  wire();
  await load();
}

document.addEventListener('DOMContentLoaded', init);
