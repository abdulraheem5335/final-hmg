import { adminApi } from './admin-api.js';
import { escapeHtml } from '/js/format.js';

// `roles` omitted = visible to every authenticated role. Where present,
// only those roles see the nav item at all - not just a disabled state,
// since a branch admin has no legitimate reason to even know these
// pages exist (branch CRUD, global content, global settings).
// `divider` starts a new group: daily work first, then the website's content.
const NAV_ITEMS = [
  { href: '/admin/index.html', label: 'Dashboard' },
  { href: '/admin/bookings.html', label: 'Bookings' },
  { href: '/admin/calendar.html', label: 'Calendar' },
  { href: '/admin/customers.html', label: 'Customers' },
  { href: '/admin/branch-settings.html', label: 'My Branch', roles: ['admin', 'staff'] },
  { href: '/admin/services.html', label: 'Services', roles: ['superadmin'], divider: true },
  { href: '/admin/branches.html', label: 'Branches', roles: ['superadmin'] },
  { href: '/admin/gallery.html', label: 'Gallery', roles: ['superadmin'] },
  { href: '/admin/reviews.html', label: 'Reviews', roles: ['superadmin'] },
  { href: '/admin/faqs.html', label: 'FAQs', roles: ['superadmin'] },
  { href: '/admin/settings.html', label: 'Settings', roles: ['superadmin'] },
];

const ROLE_LABELS = { superadmin: 'Owner', admin: 'Branch Admin', staff: 'Staff' };

const ICONS = {
  menu: 'M3 5h16M3 11h16M3 17h16',
  search: 'M9.5 4a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM13.5 13.5 19 19',
  bell: 'M5 16V9.5a6 6 0 0 1 12 0V16M2.5 16h17M9 19.5h4',
};
const icon = (name) => `<svg class="icon" viewBox="0 0 22 22" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;

const brand = `
  <a class="brand" href="/admin/index.html">
    <span class="brand__logo" aria-hidden="true"><span></span><span></span><span></span><span></span></span>
    <span class="brand__name">HMG <span class="brand__tag">Admin</span></span>
  </a>`;

/** "Mon 21 Dec", with the year only when it is not this year. */
export function shortDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const options = { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' };
  if (y !== new Date().getFullYear()) options.year = 'numeric';
  return new Intl.DateTimeFormat('en-GB', options).format(new Date(Date.UTC(y, m - 1, d))).replace(',', '');
}

/** Every branch is stored as "HMG by Salman — City Branch"; lists only need the last part. */
export function shortBranch(name) {
  return String(name ?? '').replace(/^HMG(?: by Salman)?\s*[—–-]\s*/, '');
}

function renderSidebar(user) {
  const sidebar = document.getElementById('admin-sidebar');
  if (!sidebar) return;
  const page = window.location.pathname.split('/').pop() || 'index.html';
  const items = NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(user.role));

  sidebar.innerHTML = `
    ${brand}
    ${user.role !== 'superadmin' && user.branch ? `<p class="sidebar__branch">${escapeHtml(shortBranch(user.branch.name))}</p>` : ''}
    <nav class="sidebar__nav" aria-label="Admin">
      ${items
        .map((item) => {
          const isActive = item.href.endsWith(`/${page}`);
          return `${item.divider ? '<hr />' : ''}<a class="sidebar__link ${isActive ? 'is-active' : ''}" ${isActive ? 'aria-current="page"' : ''} href="${item.href}">${item.label}</a>`;
        })
        .join('')}
    </nav>
    <div class="sidebar__footer">
      <a class="sidebar__link" href="/" target="_blank" rel="noopener">View Public Site</a>
    </div>
  `;
}

function renderTopbar(user) {
  const topbar = document.getElementById('admin-topbar');
  if (!topbar) return;

  const roleLine = user.role === 'superadmin'
    ? ROLE_LABELS.superadmin
    : `${ROLE_LABELS[user.role] || 'Admin'}${user.branch ? `, ${escapeHtml(shortBranch(user.branch.name))}` : ''}`;

  topbar.innerHTML = `
    <button type="button" class="icon-btn sidebar-toggle" id="sidebarToggle" aria-label="Menu" aria-expanded="false" aria-controls="admin-sidebar">${icon('menu')}</button>
    ${brand}
    <form class="topbar__search" role="search" data-topbar-search>
      ${icon('search')}
      <input type="search" placeholder="Search bookings or customers…" aria-label="Search bookings or customers" />
    </form>
    <div class="topbar__right">
      <div class="notif" data-notif>
        <button type="button" class="icon-btn" data-notif-btn aria-label="Notifications" aria-expanded="false">
          ${icon('bell')}<span class="notif-dot" data-notif-dot></span>
        </button>
        <div class="notif-panel" data-notif-panel hidden></div>
      </div>
      <div class="profile"><strong>${escapeHtml(user.name)}</strong><span>${roleLine}</span></div>
      <button type="button" class="btn btn--outline btn--sm" data-logout-btn>Sign Out</button>
    </div>
  `;

  const searchForm = topbar.querySelector('[data-topbar-search]');
  searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = searchForm.querySelector('input').value.trim();
    if (q) window.location.href = `/admin/bookings.html?q=${encodeURIComponent(q)}`;
  });

  topbar.querySelector('[data-logout-btn]').addEventListener('click', async () => {
    try { await adminApi.post('/auth/logout', {}); } catch { /* proceed regardless */ }
    window.location.href = '/admin/login.html';
  });

  initNotifications(topbar);
}

async function initNotifications(topbar) {
  const wrap = topbar.querySelector('[data-notif]');
  const btn = topbar.querySelector('[data-notif-btn]');
  const dot = topbar.querySelector('[data-notif-dot]');
  const panel = topbar.querySelector('[data-notif-panel]');

  async function refresh() {
    try {
      const { data, unreadCount } = await adminApi.get('/dashboard/notifications', { unreadOnly: 'false' });
      dot.classList.toggle('is-visible', unreadCount > 0);
      btn.setAttribute('aria-label', unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications');
      // Messages contain the name a customer typed, so they are always escaped.
      panel.innerHTML = data.length
        ? data.slice(0, 8).map((n) => `<p class="${n.isRead ? '' : 'is-unread'}">${escapeHtml(n.message)}</p>`).join('')
          + (unreadCount > 0 ? '<div class="notif-panel__foot"><button type="button" class="btn btn--outline btn--sm btn--full" data-mark-all>Mark All as Read</button></div>' : '')
        : '<p>No notifications yet.</p>';

      const markAllBtn = panel.querySelector('[data-mark-all]');
      if (markAllBtn) {
        markAllBtn.addEventListener('click', async () => {
          await adminApi.patch('/dashboard/notifications/read-all', {});
          await refresh();
          btn.focus();
        });
      }
    } catch {
      panel.innerHTML = '<p>Couldn’t load notifications.</p>';
    }
  }

  function toggle(open) {
    panel.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
  }

  btn.addEventListener('click', () => {
    toggle(panel.hidden);
    if (!panel.hidden) refresh();
  });
  // Pressing, not clicking: a button inside the panel may be gone by the time a click arrives here.
  document.addEventListener('pointerdown', (e) => { if (!wrap.contains(e.target)) toggle(false); });
  wrap.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) { toggle(false); btn.focus(); }
  });

  refresh();
  setInterval(refresh, 45000);
}

/**
 * Hides/shows every element on the CURRENT page marked with
 * data-superadmin-only or data-branch-scoped-only, based on the logged-in
 * user's role. Runs automatically as part of requireAdmin() for static
 * markup (nav items are handled separately in renderSidebar; this covers
 * page-body elements like a "Most Active Branch" panel, a Branch filter
 * dropdown, or a Branch table header).
 *
 * This only covers markup already in the DOM at the time it runs.
 * Content injected later by a page's own script (e.g. table rows built
 * from a fetch response) needs to check the role itself when building
 * that markup - see bookings.js/calendar.js/dashboard.js for the pattern.
 */
function applyRoleVisibility(user) {
  const isSuperadmin = user.role === 'superadmin';
  document.querySelectorAll('[data-superadmin-only]').forEach((el) => {
    el.style.display = isSuperadmin ? '' : 'none';
  });
  document.querySelectorAll('[data-branch-scoped-only]').forEach((el) => {
    el.style.display = isSuperadmin ? 'none' : '';
  });
}

/**
 * Wires up the menu on small screens: the button in the topbar, a
 * tap-outside backdrop, closing on Escape, and closing whenever a link in it
 * is tapped (this avoids a flash of the open menu if the browser restores
 * the page later). While it is open the page behind it cannot be scrolled
 * or reached with the keyboard.
 */
function initSidebarToggle() {
  const sidebar = document.getElementById('admin-sidebar');
  const main = document.getElementById('admin-main');
  const toggle = document.getElementById('sidebarToggle');
  if (!sidebar || !toggle) return;

  const backdrop = document.createElement('div');
  backdrop.className = 'sidebar-backdrop';
  document.body.appendChild(backdrop);

  function setOpen(open) {
    if (open === sidebar.classList.contains('is-open')) return;
    sidebar.classList.toggle('is-open', open);
    backdrop.classList.toggle('is-open', open);
    document.body.classList.toggle('sidebar-locked', open);
    main.inert = open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) sidebar.querySelector('.sidebar__link').focus();
    else toggle.focus();
  }

  toggle.addEventListener('click', () => setOpen(true));
  backdrop.addEventListener('click', () => setOpen(false));
  sidebar.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
  // Turning a tablet can bring the full sidebar back while the menu is open.
  window.matchMedia('(min-width: 1101px)').addEventListener('change', (e) => { if (e.matches) setOpen(false); });
}

/**
 * Verifies the admin session (with one silent refresh attempt), renders
 * the shared sidebar/topbar, and applies role-based visibility rules.
 * Every admin page script should await this before making its own API
 * calls, so an expired session redirects to login before any
 * page-specific fetch fails confusingly.
 *
 * Pass { allowRoles: ['superadmin'] } on pages that are ENTIRELY
 * off-limits to a branch-scoped user (branches.html, services.html,
 * gallery.html, reviews.html, faqs.html, settings.html) - a user whose
 * role isn't in the list is redirected to the dashboard before the page
 * ever renders its own content, rather than just hiding buttons and
 * letting them see a page they have no reason to be on.
 */
export async function requireAdmin({ allowRoles } = {}) {
  const { data } = await adminApi.get('/auth/me');
  const user = data.user;

  if (allowRoles && !allowRoles.includes(user.role)) {
    window.location.href = '/admin/index.html';
    throw new Error('Redirecting: insufficient role for this page.');
  }

  renderSidebar(user);
  renderTopbar(user);
  applyRoleVisibility(user);
  initSidebarToggle();
  return user;
}
