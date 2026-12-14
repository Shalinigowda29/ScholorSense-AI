import { signIn, currentUser, signOut } from './auth.js';
import { renderDashboard } from './dashboard.js';

const root = document.getElementById('app');

function renderLogin(message = '') {
  root.innerHTML = `<main class="login-shell"><form class="login-card" id="login-form">
    <div class="login-brand"><span class="brand-symbol">✦</span><span>ScholarSense <b>AI</b></span></div>
    <span class="eyebrow">ACADEMIC INTELLIGENCE PLATFORM</span><h1>Welcome back</h1><p>Sign in to view your academic workspace.</p>
    <label for="email">Email address</label><div class="login-input"><span>✉</span><input id="email" name="email" type="email" autocomplete="username" required placeholder="you@college.edu" /></div>
    <label for="password">Password</label><div class="login-input"><span>▣</span><input id="password" name="password" type="password" autocomplete="current-password" minlength="8" required placeholder="Enter your password" /></div>
    <div id="login-error" class="error-banner" role="alert" ${message ? '' : 'hidden'}>${escapeHtml(message)}</div>
    <button class="primary-button" id="login-submit">Sign in</button>
    <small class="privacy-note">Access is restricted to authorized institutional accounts. No public registration is available.</small>
  </form></main>`;
  root.querySelector('#login-form').addEventListener('submit', async event => {
    event.preventDefault();
    const button = root.querySelector('#login-submit');
    const error = root.querySelector('#login-error');
    button.disabled = true; button.textContent = 'Signing in…'; error.hidden = true;
    try { const user = await signIn(root.querySelector('#email').value.trim(), root.querySelector('#password').value); await showDashboard(user); }
    catch (err) { error.textContent = err.message; error.hidden = false; }
    finally { button.disabled = false; button.textContent = 'Sign in'; }
  });
}

async function showDashboard(user) {
  try { await renderDashboard(root, user, () => { signOut(); renderLogin(); }); }
  catch (error) { renderLogin(error.message); }
}

function escapeHtml(value) { return String(value).replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch])); }

window.addEventListener('scholarsense:session-expired', () => renderLogin('Your session expired. Please sign in again.'));

async function init() {
  const token = sessionStorage.getItem('scholarsense_token');
  if (!token) return renderLogin();
  try { const user = await currentUser(); await showDashboard(user); }
  catch { signOut(); renderLogin('Please sign in to continue.'); }
}

init();
