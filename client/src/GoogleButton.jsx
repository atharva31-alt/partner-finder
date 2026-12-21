import { useEffect, useRef, useState } from 'react';
import { GoogleLogin } from '@react-oauth/google';
import api from './api';

// Resolve even on network errors because a visitor might never sign in.
async function probe(timeout = 25000) {
  try {
    const { data } = await api.get('/health', { timeout });
    return { ready: data?.ok === true };
  } catch (error) {
    return { ready: false, error };
  }
}

// Retry only the health check, never the account-creating POST.
async function waitForApi(early) {
  // A waking proxy can fail several GETs immediately. Budget by elapsed time
  // so a burst of transient errors cannot consume the entire startup window.
  const deadline = performance.now() + 95000;
  for (let attempt = 0; performance.now() < deadline; attempt++) {
    const remaining = deadline - performance.now();
    const result = attempt === 0 && early ? early : probe(Math.max(1, Math.min(25000, remaining)));
    const { ready, error } = await result;
    if (ready) return;
    const status = error?.response?.status;
    if (status && status !== 408 && status < 500) throw error;
    if (!navigator.onLine) break;
    const delay = Math.min(1000 * 2 ** attempt, 5000, deadline - performance.now());
    if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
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
    <div style={{ display: 'flex', minHeight: 40, flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      {progress ? <p role="status" className="meta">{progress}</p> : !busy && <GoogleLogin
        onSuccess={handleSuccess}
        onError={() => setError('Google sign-in was cancelled or blocked.')}
        theme="outline" size="large" width="300" text="continue_with"
      />}
      {error && <p role="alert" style={{ color: 'var(--bad)', fontSize: 13, margin: 0 }}>{error}</p>}
    </div>
  );
}
