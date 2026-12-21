import { api } from './api.js';
import { getSettings, groupServices, serviceListHtml, initFilter } from './main.js';

async function init() {
  const grid = document.querySelector('[data-services-grid]');
  if (!grid) return;

  let groups;
  try {
    groups = groupServices((await api.get('/services')).data);
  } catch {
    grid.innerHTML = '<p class="state-msg">We couldn’t load services right now. Please refresh the page or call us.</p>';
    return;
  }
  if (!groups.length) {
    grid.innerHTML = '<p class="state-msg">Services will appear here shortly.</p>';
    return;
  }

  const { currency } = await getSettings();
  const render = (category) => {
    grid.innerHTML = serviceListHtml(groups.filter((g) => category === 'All' || g.category === category), currency, 2);
  };
  initFilter(document.querySelector('[data-category-tabs]'), groups.map((g) => g.category), render);
}

document.addEventListener('DOMContentLoaded', init);
