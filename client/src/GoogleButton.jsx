import { useEffect, useRef, useState } from 'react';
import { GoogleLogin } from '@react-oauth/google';
import api from './api';

// Resolve even on network errors because a visitor might never sign in.
async function probe() {
  try {
    const { data } = await api.get('/health', { timeout: 25000 });
    return { ready: data?.ok === true };
  } catch (error) {
    return { ready: false, error };
  }
}

// Retry only the health check, never the account-creating POST.
async function waitForApi(early) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { ready, error } = await (attempt === 0 && early ? early : probe());
    if (ready) return;
    const status = error?.response?.status;
    if (status && ![408, 500, 502, 503, 504].includes(status)) throw error;
    if (attempt < 3) await new Promise(resolve => setTimeout(resolve, 1000 * 2 ** attempt));
  }
  throw new Error('Service unavailable');
}

export default function GoogleButton({ onLogin, busy, setBusy }) {
  const [error, setError] = useState('');
  const [progress, setProgress] = useState('');
  const pending = useRef(false);
  const wake = useRef(null);

  // Overlap one wake-up request with Google SDK loading and account selection.
  // An idle login page never polls. Discard old results on a later sign-in.
  useEffect(() => {
    wake.current ??= { started: performance.now(), request: probe() };
  }, []);

  const handleSuccess = async ({ credential }) => {
    if (busy || pending.current) return;
    if (!credential) return setError('Google did not return a credential. Please try again.');
    pending.current = true;
    setBusy(true);
    setError('');
    setProgress('Connecting to Partner-Finder…');
    const timer = setTimeout(() => setProgress('Starting the server. Keep this tab open and sign-in will continue automatically.'), 2500);
    try {
      const early = wake.current;
      wake.current = null;
      await waitForApi(early && performance.now() - early.started < 60000 ? early.request : null);
      clearTimeout(timer);
      setProgress('Signing in with Google…');
      const { data } = await api.post('/auth/google', { credential }, { timeout: 45000 });
      onLogin(data);
    } catch (e) {
      setError(e.response?.data?.message || 'Could not finish signing in. Check your connection and try again.');
    } finally {
      clearTimeout(timer);
      pending.current = false;
      setProgress('');
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      {progress ? <p role="status" className="meta">{progress}</p> : !busy && <GoogleLogin
        onSuccess={handleSuccess}
        onError={() => setError('Google sign-in was cancelled or blocked.')}
        theme="outline" size="large" width="300" text="continue_with"
      />}
      {error && <p role="alert" style={{ color: 'var(--bad)', fontSize: 13, margin: 0 }}>{error}</p>}
    </div>
  );
}
