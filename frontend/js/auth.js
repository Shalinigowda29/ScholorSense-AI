import { api } from './api.js';

export async function signIn(email, password) {
  const data = await api('/auth/login', { method: 'POST', body: { email, password } });
  sessionStorage.setItem('scholarsense_token', data.token);
  return data.user;
}

export async function currentUser() {
  const data = await api('/auth/me');
  return data.user;
}

export function signOut() {
  sessionStorage.removeItem('scholarsense_token');
}
