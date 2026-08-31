import { api } from './api.js';
import { branchCardHtml } from './main.js';

async function init() {
  const grid = document.querySelector('[data-branches-grid]');
  if (!grid) return;

  grid.innerHTML = '<p class="state-msg">Loading branches…</p>';
  try {
    const { data } = await api.get('/branches');
    if (!data.length) {
      grid.innerHTML = '<p class="state-msg">No branches available yet. Please check back soon.</p>';
      return;
    }
    grid.innerHTML = data.map((b) => branchCardHtml(b)).join('');
  } catch {
    grid.innerHTML = '<p class="state-msg">We couldn\u2019t load branches right now. Please refresh the page or message us on WhatsApp.</p>';
  }
}

document.addEventListener('DOMContentLoaded', init);
