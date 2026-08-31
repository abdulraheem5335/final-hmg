import { requireAdmin } from '../admin-common.js';
import { adminApi, ApiRequestError } from '../admin-api.js';

const f = {
  businessName: () => document.querySelector('[data-field-businessname]'),
  currency: () => document.querySelector('[data-field-currency]'),
  phone: () => document.querySelector('[data-field-phone]'),
  whatsapp: () => document.querySelector('[data-field-whatsapp]'),
  email: () => document.querySelector('[data-field-email]'),
  instagram: () => document.querySelector('[data-field-instagram]'),
  minNotice: () => document.querySelector('[data-field-minnotice]'),
  maxAdvance: () => document.querySelector('[data-field-maxadvance]'),
  slotInterval: () => document.querySelector('[data-field-slotinterval]'),
  buffer: () => document.querySelector('[data-field-buffer]'),
  cancelPolicy: () => document.querySelector('[data-field-cancelpolicy]'),
  heroHeadline: () => document.querySelector('[data-field-hero-headline]'),
  heroDescription: () => document.querySelector('[data-field-hero-description]'),
  heroCta1: () => document.querySelector('[data-field-hero-cta1]'),
  heroCta2: () => document.querySelector('[data-field-hero-cta2]'),
};

async function load() {
  const { data: s } = await adminApi.get('/settings/admin');
  f.businessName().value = s.businessName || '';
  f.currency().value = s.currency || 'PKR';
  f.phone().value = s.phone || '';
  f.whatsapp().value = s.whatsapp || '';
  f.email().value = s.email || '';
  f.instagram().value = s.instagram || '';
  f.minNotice().value = s.bookingRules?.minNoticeMinutes ?? 30;
  f.maxAdvance().value = s.bookingRules?.maxAdvanceDays ?? 30;
  f.slotInterval().value = s.bookingRules?.slotIntervalMinutes ?? 15;
  f.buffer().value = s.bookingRules?.bufferMinutes ?? 0;
  f.cancelPolicy().value = s.cancellationPolicy || '';
  f.heroHeadline().value = s.content?.hero?.headline || '';
  f.heroDescription().value = s.content?.hero?.description || '';
  f.heroCta1().value = s.content?.hero?.ctaPrimaryLabel || '';
  f.heroCta2().value = s.content?.hero?.ctaSecondaryLabel || '';
}

async function save() {
  const successEl = document.querySelector('[data-save-success]');
  const errorEl = document.querySelector('[data-save-error]');
  successEl.style.display = 'none';
  errorEl.style.display = 'none';

  const payload = {
    businessName: f.businessName().value.trim(),
    currency: f.currency().value.trim(),
    phone: f.phone().value.trim(),
    whatsapp: f.whatsapp().value.trim(),
    email: f.email().value.trim(),
    instagram: f.instagram().value.trim(),
    bookingRules: {
      minNoticeMinutes: Number(f.minNotice().value) || 0,
      maxAdvanceDays: Number(f.maxAdvance().value) || 1,
      slotIntervalMinutes: Number(f.slotInterval().value) || 15,
      bufferMinutes: Number(f.buffer().value) || 0,
    },
    cancellationPolicy: f.cancelPolicy().value.trim(),
    content: {
      hero: {
        headline: f.heroHeadline().value,
        description: f.heroDescription().value.trim(),
        ctaPrimaryLabel: f.heroCta1().value.trim(),
        ctaSecondaryLabel: f.heroCta2().value.trim(),
      },
    },
  };

  const btn = document.querySelector('[data-save-settings]');
  btn.disabled = true;
  try {
    await adminApi.patch('/settings', payload);
    successEl.style.display = 'block';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) {
    errorEl.textContent = err instanceof ApiRequestError ? (err.details ? err.details.map((d) => d.message).join(' ') : err.message) : 'Could not save settings.';
    errorEl.style.display = 'block';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } finally {
    btn.disabled = false;
  }
}

async function init() {
  await requireAdmin({ allowRoles: ['superadmin'] });
  await load();
  document.querySelector('[data-save-settings]').addEventListener('click', save);
}

document.addEventListener('DOMContentLoaded', init);
