const DEFAULT_API_URL = 'http://localhost:5000/api';

export function getApiBase() {
  return (window.SCHOLARSENSE_API_URL || DEFAULT_API_URL).replace(/\/$/, '');
}

export async function api(path, options = {}) {
  const token = sessionStorage.getItem('scholarsense_token');
  const headers = { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(`${getApiBase()}${path.startsWith('/') ? path : `/${path}`}`, {
      ...options,
      headers,
      body: options.body && typeof options.body !== 'string' ? JSON.stringify(options.body) : options.body,
    });
  } catch {
    throw new Error('Cannot reach the ScholarSense API. Make sure the backend is running on port 5000.');
  }
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    sessionStorage.removeItem('scholarsense_token');
    window.dispatchEvent(new CustomEvent('scholarsense:session-expired'));
  }
  if (!response.ok) throw new Error(data.message || `Request failed (${response.status}).`);
  return data;
}
