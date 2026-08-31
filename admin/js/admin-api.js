// The public site's fetch wrapper is served at /js/api.js by the same
// Express app (public/ is mounted at the root). Reusing it here avoids
// duplicating fetch/error-handling logic between the two frontends.
import { api as baseApi, ApiRequestError } from '/js/api.js';

function currentPathForRedirect() {
  return encodeURIComponent(window.location.pathname + window.location.search);
}

async function withSessionGuard(fn) {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ApiRequestError && (err.code === 'NO_TOKEN' || err.code === 'TOKEN_EXPIRED' || err.code === 'TOKEN_INVALID' || err.code === 'ACCOUNT_INACTIVE')) {
      // Try a silent refresh once before giving up and sending the admin to login.
      try {
        await baseApi.post('/auth/refresh', {});
        return await fn();
      } catch {
        window.location.href = `/admin/login.html?redirect=${currentPathForRedirect()}`;
        // Never resolves - the redirect is in flight.
        return new Promise(() => {});
      }
    }
    throw err;
  }
}

async function uploadImageRequest(file, folder) {
  const formData = new FormData();
  formData.append('image', file);
  if (folder) formData.append('folder', folder);

  let res;
  try {
    res = await fetch('/api/uploads/image', {
      method: 'POST',
      body: formData, // no Content-Type header - the browser sets the multipart boundary itself
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiRequestError("We couldn't reach the server to upload that image. Please check your connection and try again.", { status: 0, code: 'NETWORK_ERROR' });
  }

  let json = null;
  try {
    json = await res.json();
  } catch {
    // non-JSON response
  }

  if (!res.ok || !json || json.success === false) {
    const err = json && json.error;
    throw new ApiRequestError((err && err.message) || 'The image upload failed.', { status: res.status, code: err && err.code, details: err && err.details });
  }

  return json;
}

export const adminApi = {
  get: (path, query) => withSessionGuard(() => baseApi.get(path, query)),
  post: (path, body) => withSessionGuard(() => baseApi.post(path, body)),
  patch: (path, body) => withSessionGuard(() => baseApi.patch(path, body)),
  del: (path) => withSessionGuard(() => baseApi.del(path)),
  uploadImage: (file, folder) => withSessionGuard(() => uploadImageRequest(file, folder)),
};

export { ApiRequestError };
