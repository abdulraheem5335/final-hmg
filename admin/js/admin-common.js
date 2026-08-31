import { adminApi } from './admin-api.js';
import { escapeHtml } from '/js/format.js';

// `roles` omitted = visible to every authenticated role. Where present,
// only those roles see the nav item at all - not just a disabled state,
// since a branch admin has no legitimate reason to even know these
// pages exist (branch CRUD, global content, global settings).
const NAV_ITEMS = [
  { href: '/admin/index.html', label: 'Dashboard' },
  { href: '/admin/bookings.html', label: 'Bookings' },
  { href: '/admin/calendar.html', label: 'Calendar' },
  { href: '/admin/customers.html', label: 'Customers' },
  { href: '/admin/branch-settings.html', label: 'My Branch', roles: ['admin', 'staff'] },
  { href: '/admin/services.html', label: 'Services', roles: ['superadmin'] },
  { href: '/admin/branches.html', label: 'Branches', roles: ['superadmin'] },
  { href: '/admin/gallery.html', label: 'Gallery', roles: ['superadmin'] },
  { href: '/admin/reviews.html', label: 'Reviews', roles: ['superadmin'] },
  { href: '/admin/faqs.html', label: 'FAQs', roles: ['superadmin'] },
  { href: '/admin/settings.html', label: 'Settings', roles: ['superadmin'] },
];

const ROLE_LABELS = { superadmin: 'Owner', admin: 'Branch Admin', staff: 'Staff' };

function initials(name) {
  return (name || '?')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function renderSidebar(user) {
  const sidebar = document.getElementById('admin-sidebar');
  if (!sidebar) return;
  const current = window.location.pathname.replace(/\/$/, '') || '/admin/index.html';
  const items = NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(user.role));

  sidebar.innerHTML = `
    <div class="sidebar__brand">HMG <span>Admin</span></div>
    ${user.role !== 'superadmin' && user.branch ? `<div class="sidebar__branch-badge">${escapeHtml(user.branch.name)}</div>` : ''}
    <nav class="sidebar__nav">
      ${items.map(
        (item) => `<a class="sidebar__link ${current.endsWith(item.href.replace('/admin', '')) || current === item.href ? 'is-active' : ''}" href="${item.href}">${item.label}</a>`
      ).join('')}
    </nav>
    <div class="sidebar__footer">
      <a class="sidebar__link" href="/" target="_blank" rel="noopener">View Public Site ↗</a>
    </div>
  `;
}

function renderTopbar(user) {
  const topbar = document.getElementById('admin-topbar');
  if (!topbar) return;

  const title = document.body.dataset.pageTitle || document.title.split('—')[0].trim();
  const roleLine = user.role === 'superadmin'
    ? ROLE_LABELS.superadmin
    : `${ROLE_LABELS[user.role] || 'Admin'}${user.branch ? ` · ${escapeHtml(user.branch.name)}` : ''}`;

  topbar.innerHTML = `
    <button class="sidebar-toggle" id="sidebarToggle" aria-label="Open menu" aria-expanded="false" aria-controls="admin-sidebar">☰</button>
    <div class="topbar__title">${title}</div>
    <div class="topbar__right">
      <form class="topbar__search" data-topbar-search>
        <span aria-hidden="true">🔍</span>
        <input type="search" placeholder="Search bookings or customers…" aria-label="Search" />
      </form>
      <div style="position:relative;">
        <button class="notif-btn" data-notif-btn aria-label="Notifications">
          🔔<span class="notif-dot" data-notif-dot></span>
        </button>
        <div data-notif-panel style="display:none; position:absolute; right:0; top:44px; width:min(320px, calc(100vw - 24px)); background:var(--a-surface); border:1px solid var(--a-line-soft); border-radius:10px; box-shadow:var(--a-shadow-lg); z-index:20; max-height:360px; overflow-y:auto;"></div>
      </div>
      <div class="profile-chip">
        <div class="profile-avatar">${initials(user.name)}</div>
        <div>
          <div class="profile-name">${user.name}</div>
          <div class="profile-role">${roleLine}</div>
        </div>
      </div>
      <button class="logout-link" data-logout-btn>Sign Out</button>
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
  const btn = topbar.querySelector('[data-notif-btn]');
  const dot = topbar.querySelector('[data-notif-dot]');
  const panel = topbar.querySelector('[data-notif-panel]');

  async function refresh() {
    try {
      const { data, unreadCount } = await adminApi.get('/dashboard/notifications', { unreadOnly: 'false' });
      dot.classList.toggle('is-visible', unreadCount > 0);
      panel.innerHTML = data.length
        ? data
            .slice(0, 8)
            .map(
              (n) => `<div style="padding:12px 16px; border-bottom:1px solid var(--a-line); font-size:0.82rem; ${n.isRead ? 'color:var(--a-ink-soft);' : 'font-weight:600;'}">${n.message}</div>`
            )
            .join('') + `<div style="padding:10px 16px;"><button class="btn btn--sm btn--outline btn--full" data-mark-all>Mark all as read</button></div>`
        : `<div style="padding:16px; font-size:0.82rem; color:var(--a-ink-soft);">No notifications yet.</div>`;

      const markAllBtn = panel.querySelector('[data-mark-all]');
      if (markAllBtn) {
        markAllBtn.addEventListener('click', async () => {
          await adminApi.patch('/dashboard/notifications/read-all', {});
          refresh();
        });
      }
    } catch {
      panel.innerHTML = `<div style="padding:16px; font-size:0.82rem; color:var(--a-ink-soft);">Couldn't load notifications.</div>`;
    }
  }

  btn.addEventListener('click', () => {
    const willOpen = panel.style.display === 'none';
    panel.style.display = willOpen ? 'block' : 'none';
    if (willOpen) refresh();
  });
  document.addEventListener('click', (e) => {
    if (!panel.contains(e.target) && e.target !== btn) panel.style.display = 'none';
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
 * Wires up the mobile sidebar toggle: the hamburger button in the topbar,
 * a tap-outside backdrop, closing on Escape, and closing whenever a nav
 * link inside the sidebar is tapped (since navigation on this multi-page
 * site is a full page load, this just avoids a flash of the open drawer
 * on the next page if the browser preserves scroll state).
 * Body scroll is locked while the drawer is open so the page behind it
 * doesn't scroll on touch devices.
 */
function initSidebarToggle() {
  const sidebar = document.getElementById('admin-sidebar');
  const toggle = document.getElementById('sidebarToggle');
  if (!sidebar || !toggle) return;

  let backdrop = document.querySelector('[data-sidebar-backdrop]');
  if (!backdrop) {
    backdrop = document.createElement('div');
    backdrop.className = 'sidebar-backdrop';
    backdrop.setAttribute('data-sidebar-backdrop', '');
    document.body.appendChild(backdrop);
  }

  function closeSidebar() {
    sidebar.classList.remove('is-open');
    backdrop.classList.remove('is-open');
    document.body.classList.remove('sidebar-locked');
    toggle.setAttribute('aria-expanded', 'false');
  }
  function openSidebar() {
    sidebar.classList.add('is-open');
    backdrop.classList.add('is-open');
    document.body.classList.add('sidebar-locked');
    toggle.setAttribute('aria-expanded', 'true');
  }

  toggle.addEventListener('click', () => {
    sidebar.classList.contains('is-open') ? closeSidebar() : openSidebar();
  });
  backdrop.addEventListener('click', closeSidebar);
  sidebar.addEventListener('click', (e) => {
    if (e.target.closest('a')) closeSidebar();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSidebar();
  });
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
