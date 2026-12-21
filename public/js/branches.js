import { api } from './api.js';
import { dayName, shortBranchName, branchTodayText, branchActionsHtml } from './main.js';
import { friendlyTime, escapeHtml } from './format.js';

/** Weekly hours, with neighbouring days that share the same hours joined up. */
function weekHoursHtml(openingHours = []) {
  const runs = [];
  [1, 2, 3, 4, 5, 6, 0].forEach((day) => {
    const h = openingHours.find((x) => x.day === day);
    if (!h) return;
    const text = h.isClosed ? 'Closed' : `${friendlyTime(h.open)} – ${friendlyTime(h.close)}`;
    const last = runs[runs.length - 1];
    if (last && last.text === text) {
      last.to = day;
      last.count += 1;
    } else {
      runs.push({ from: day, to: day, count: 1, text });
    }
  });
  return runs
    .map((run) => {
      const days = run.count === 7 ? 'Every day' : run.count === 1 ? dayName(run.from) : `${dayName(run.from)} to ${dayName(run.to)}`;
      return `<span>${days}, ${run.text}</span>`;
    })
    .join('');
}

function placeHtml(b) {
  const hours = weekHoursHtml(b.openingHours);
  return `
    <article class="place" id="${escapeHtml(b.slug)}">
      <div>
        <h2>${escapeHtml(shortBranchName(b.name))}</h2>
        <p class="place-today">${branchTodayText(b)}</p>
        ${b.image ? `<img class="place-photo" src="${escapeHtml(b.image)}" alt="${escapeHtml(b.name)}" width="900" height="600" loading="lazy" />` : ''}
      </div>
      <dl class="facts">
        <div><dt>Address</dt><dd>${escapeHtml(b.address)}</dd></div>
        ${hours ? `<div><dt>Hours</dt><dd>${hours}</dd></div>` : ''}
        ${b.phone ? `<div><dt>Phone</dt><dd>${escapeHtml(b.phone)}</dd></div>` : ''}
      </dl>
      <div class="place-actions">${branchActionsHtml(b)}</div>
    </article>`;
}

async function init() {
  const grid = document.querySelector('[data-branches-grid]');
  if (!grid) return;

  try {
    const { data } = await api.get('/branches');
    if (!data.length) {
      grid.innerHTML = '<p class="state-msg">No branches available yet. Please check back soon.</p>';
      return;
    }
    grid.innerHTML = data.map(placeHtml).join('');
    document.querySelector('[data-branch-links]').innerHTML = data
      .map((b) => `<a class="bar-item" href="#${escapeHtml(b.slug)}">${escapeHtml(shortBranchName(b.name))}</a>`)
      .join('');
    // The list is drawn after load, so a link such as branches.html#slug needs a nudge.
    if (window.location.hash) document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView();
  } catch {
    grid.innerHTML = '<p class="state-msg">We couldn’t load branches right now. Please refresh the page or call us.</p>';
  }
}

document.addEventListener('DOMContentLoaded', init);
