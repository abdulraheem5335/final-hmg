import { api, ApiRequestError } from '/js/api.js';

function getRedirectTarget() {
  const params = new URLSearchParams(window.location.search);
  const redirect = params.get('redirect');
  if (redirect && redirect.startsWith('/admin/') && !redirect.startsWith('/admin/login')) return redirect;
  return '/admin/index.html';
}

async function init() {
  const form = document.querySelector('[data-login-form]');
  const alertEl = document.querySelector('[data-login-alert]');
  const submitBtn = document.querySelector('[data-login-submit]');
  const emailInput = document.getElementById('login-email');
  const passwordInput = document.getElementById('login-password');

  // If already signed in, skip straight to the dashboard.
  try {
    await api.get('/auth/me');
    window.location.href = getRedirectTarget();
    return;
  } catch {
    // Not signed in - show the form as normal.
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    alertEl.style.display = 'none';
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner"></span> Signing in…';

    try {
      await api.post('/auth/login', { email: emailInput.value.trim(), password: passwordInput.value });
      window.location.href = getRedirectTarget();
    } catch (err) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Sign In';
      alertEl.textContent = err instanceof ApiRequestError ? err.message : 'Something went wrong. Please try again.';
      alertEl.style.display = 'block';
    }
  });
}

document.addEventListener('DOMContentLoaded', init);
