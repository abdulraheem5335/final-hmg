import { api } from './api.js';
import { getSettings, svcCardHtml } from './main.js';

const CATEGORY_ORDER = ['Hair', 'Beard', 'Shave', 'Skin', 'Packages'];

async function init() {
  const grid = document.querySelector('[data-services-grid]');
  const tabsEl = document.querySelector('[data-category-tabs]');
  if (!grid) return;

  grid.innerHTML = '<p class="state-msg">Loading services…</p>';

  let services;
  try {
    [services] = await Promise.all([api.get('/services').then((r) => r.data)]);
  } catch {
    grid.innerHTML = '<p class="state-msg">We couldn\u2019t load services right now. Please refresh the page or message us on WhatsApp.</p>';
    return;
  }

  const settings = await getSettings();
  const categoriesPresent = CATEGORY_ORDER.filter((c) => services.some((s) => s.category === c));

  function render(activeCategory) {
    const filtered = activeCategory === 'All' ? services : services.filter((s) => s.category === activeCategory);
    if (!filtered.length) {
      grid.innerHTML = '<p class="state-msg">No services in this category yet.</p>';
      return;
    }
    grid.innerHTML = filtered.map((s) => svcCardHtml(s, settings.currency)).join('');
  }

  if (tabsEl) {
    const tabs = ['All', ...categoriesPresent];
    tabsEl.innerHTML = tabs
      .map((c, i) => `<button class="filter-pill ${i === 0 ? 'active' : ''}" data-category="${c}">${c}</button>`)
      .join('');
    tabsEl.querySelectorAll('.filter-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        tabsEl.querySelectorAll('.filter-pill').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        render(btn.dataset.category);
      });
    });
  }

  render('All');
}

document.addEventListener('DOMContentLoaded', init);
