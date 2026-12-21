import { api } from './api.js';
import { shotHtml, initFilter } from './main.js';

const CATEGORY_ORDER = ['Hair', 'Fade', 'Beard', 'Shave', 'Interior'];

async function init() {
  const grid = document.querySelector('[data-gallery-grid]');
  if (!grid) return;

  let images;
  try {
    images = (await api.get('/gallery')).data;
  } catch {
    grid.innerHTML = '<p class="state-msg">We couldn’t load the gallery right now. Please refresh the page or call us.</p>';
    return;
  }
  if (!images.length) {
    grid.innerHTML = '<p class="state-msg">Gallery photos are coming soon.</p>';
    return;
  }

  const render = (category) => {
    grid.innerHTML = images.filter((i) => category === 'All' || i.category === category).map(shotHtml).join('');
  };
  const categories = CATEGORY_ORDER.filter((c) => images.some((i) => i.category === c));
  initFilter(document.querySelector('[data-category-tabs]'), categories, render);
}

document.addEventListener('DOMContentLoaded', init);
