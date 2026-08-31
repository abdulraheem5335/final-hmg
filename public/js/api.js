// Small fetch wrapper shared by every public-site page. No build step, no
// framework - plain ES module loaded via <script type="module">.

const BASE = '/api';

class ApiRequestError extends Error {
  constructor(message, { status, code, details } = {}) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request(path, { method = 'GET', body, query } = {}) {
  let url = `${BASE}${path}`;
  if (query) {
    const params = new URLSearchParams();
    Object.entries(query).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') params.set(k, v);
    });
    const qs = params.toString();
    if (qs) url += `?${qs}`;
  }

  let res;
  try {
    res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
  } catch (networkErr) {
    throw new ApiRequestError(
      "We couldn't reach HMG right now. Please check your connection and try again, or message us on WhatsApp.",
      { status: 0, code: 'NETWORK_ERROR' }
    );
  }

  let json = null;
  try {
    json = await res.json();
  } catch {
    // non-JSON response (shouldn't normally happen)
  }

  if (!res.ok || !json || json.success === false) {
    const err = json && json.error;
    throw new ApiRequestError(
      (err && err.message) || "We couldn't complete that request. Please try again.",
      { status: res.status, code: err && err.code, details: err && err.details }
    );
  }

  return json;
}

export const api = {
  get: (path, query) => request(path, { method: 'GET', query }),
  post: (path, body) => request(path, { method: 'POST', body }),
  patch: (path, body) => request(path, { method: 'PATCH', body }),
  del: (path) => request(path, { method: 'DELETE' }),
};

export { ApiRequestError };
