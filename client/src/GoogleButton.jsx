import { useRef, useState } from 'react';
import { GoogleLogin } from '@react-oauth/google';
import api from './api';

// A sleeping service can outlast the normal HTTP timeout. Retry only the
// credential-free health check, never the account-creating POST.
async function waitForApi() {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const { data } = await api.get('/health', { timeout: 25000 });
      if (data?.ok === true) return;
    } catch (error) {
      const status = error.response?.status;
      if (status && ![408, 500, 502, 503, 504].includes(status)) throw error;
    }
    if (attempt < 3) await new Promise(resolve => setTimeout(resolve, 1000 * 2 ** attempt));
  }
  throw new Error('Service unavailable');
}

export default function GoogleButton({ onLogin, busy, setBusy }) {
  const [error, setError] = useState('');
  const [progress, setProgress] = useState('');
  const pending = useRef(false);

  const handleSuccess = async ({ credential }) => {
    if (busy || pending.current) return;
    if (!credential) return setError('Google did not return a credential. Please try again.');
    pending.current = true;
    setBusy(true);
    setError('');
    setProgress('Connecting to Partner-Finder…');
    const timer = setTimeout(() => setProgress('Starting the server. Keep this tab open and sign-in will continue automatically.'), 2500);
    try {
      await waitForApi();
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
