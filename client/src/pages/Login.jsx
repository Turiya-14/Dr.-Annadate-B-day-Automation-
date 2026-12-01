import { useState } from 'react';
import { useAuth } from '../auth.jsx';
import { Group } from '../components/ui.jsx';

export default function Login() {
  const { login } = useAuth();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(username, password);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="login-page">
      <form className="login" onSubmit={submit}>
        <img src="/pwa-192x192.png" alt="" className="app-icon" />
        <h1>Birthday Wishes</h1>
        <p className="login-sub">Dr. Amol Annadate</p>

        <Group footer={error ? <span className="inline-error">{error}</span> : null}>
          <label className="row">
            <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username" autoComplete="username" autoCapitalize="none" aria-label="Username" required />
          </label>
          <label className="row">
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" autoComplete="current-password" aria-label="Password" required />
          </label>
        </Group>

        <button type="submit" className="btn btn-filled btn-block" disabled={busy || !password}>
          {busy ? 'Logging In…' : 'Log In'}
        </button>
      </form>
    </div>
  );
}
