import { api } from './api.js';
import { escapeHtml } from './format.js';

const CATEGORY_ORDER = ['Hair', 'Fade', 'Beard', 'Shave', 'Interior'];

function galleryCardHtml(img) {
  return `
    <div class="gallery-card">
      <img src="${escapeHtml(img.imageUrl)}" alt="${escapeHtml(img.altText)}" loading="lazy" />
      <span class="gallery-card__cat">${escapeHtml(img.category)}</span>
    </div>`;
}

async function init() {
  const grid = document.querySelector('[data-gallery-grid]');
  const tabsEl = document.querySelector('[data-category-tabs]');
  if (!grid) return;

  grid.innerHTML = '<p class="state-msg">Loading gallery…</p>';

  let images;
  try {
    images = await api.get('/gallery').then((r) => r.data);
  } catch {
    grid.innerHTML = '<p class="state-msg">We couldn\u2019t load the gallery right now. Please refresh the page or message us on WhatsApp.</p>';
    return;
  }

  if (!images.length) {
    grid.innerHTML = '<p class="state-msg">Gallery photos are coming soon.</p>';
    return;
  }

  const categoriesPresent = CATEGORY_ORDER.filter((c) => images.some((i) => i.category === c));

  function render(activeCategory) {
    const filtered = activeCategory === 'All' ? images : images.filter((i) => i.category === activeCategory);
    if (!filtered.length) {
      grid.innerHTML = '<p class="state-msg">No photos in this category yet.</p>';
      return;
    }
    grid.innerHTML = filtered.map(galleryCardHtml).join('');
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
