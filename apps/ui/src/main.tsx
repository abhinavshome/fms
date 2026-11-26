import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { Dashboard } from './components/Dashboard';
import { LandingPage } from './components/LandingPage';

type Health = { status: string; database: string };
type User = {
  id: number;
  name?: string;
  email: string;
  roleId: number | null;
  roleName: string | null;
  isAdmin: boolean;
  permissions: string[];
};

const apiUrl = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

async function readJsonSafely(response: Response) {
  const text = await response.text();
  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    return { error: text };
  }
}

function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const baseUrl = apiUrl || '';

    Promise.all([
      fetch(`${baseUrl}/api/health`).then(async (response) => {
        if (!response.ok) return null;
        return readJsonSafely(response);
      }),
      fetch(`${baseUrl}/api/users/me`, { credentials: 'include' }).then(async (response) => {
        if (!response.ok) return null;
        const body = await readJsonSafely(response);
        return body;
      })
    ])
      .then(([healthBody, sessionBody]) => {
        setHealth(healthBody ?? null);
        setUser(sessionBody?.user ?? null);
      })
      .catch(() => setError('The API is unavailable. Start the API and try again.'))
      .finally(() => setLoading(false));
  }, []);

  async function login(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      const response = await fetch(`${(apiUrl || '')}/api/users/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const body = await readJsonSafely(response);
      if (!response.ok) throw new Error(body?.error ?? 'Unable to sign in.');
      setUser(body.user);
      setPassword('');
    } catch (loginError) {
      const message = loginError instanceof Error ? loginError.message : 'Unable to sign in.';
      setError(message.includes('<!DOCTYPE') ? 'The login request reached the wrong server. Check the API connection and try again.' : message);
    } finally {
      setSubmitting(false);
    }
  }

  async function signUp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      const response = await fetch(`${apiUrl}/api/users/signup`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password })
      });
      const body = await readJsonSafely(response);
      if (!response.ok) throw new Error(body?.error ?? 'Unable to create your account.');
      setUser(body.user);
      setName('');
      setEmail('');
      setPassword('');
    } catch (signupError) {
      const message = signupError instanceof Error ? signupError.message : 'Unable to create your account.';
      setError(message.includes('<!DOCTYPE') ? 'The sign-up request reached the wrong server. Check the API connection and try again.' : message);
    } finally {
      setSubmitting(false);
    }
  }

  async function logout() {
    await fetch(`${apiUrl || ''}/api/users/logout`, { method: 'POST', credentials: 'include' });
    setUser(null);
  }

  const online = health?.status === 'ok' && health.database === 'connected';

  if (loading) {
    return (
      <main className="loading-screen">
        <span className="brand-symbol">F</span>
        <p>Loading FMS workspace...</p>
      </main>
    );
  }

  if (!user) {
    return (
      <LandingPage
        online={online}
        email={email}
        password={password}
        name={name}
        error={error}
        submitting={submitting}
        onEmailChange={setEmail}
        onPasswordChange={setPassword}
        onNameChange={setName}
        onLogin={login}
        onSignUp={signUp}
      />
    );
  }

  if (!user.roleId && !user.isAdmin) {
    return (
      <main className="access-pending-screen">
        <div className="access-pending-card">
          <span className="brand-symbol">F</span>
          <p className="eyebrow">ACCOUNT CREATED</p>
          <h1>Access is awaiting assignment</h1>
          <p>Your account is ready. A system administrator must assign a role before you can access factory modules.</p>
          <div className="pending-user-chip">{user.name || user.email}<span>{user.email}</span></div>
          <button className="secondary-action" onClick={logout}>Sign out</button>
        </div>
      </main>
    );
  }

  return <Dashboard user={user} online={online} onLogout={logout} onUserUpdate={setUser} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
