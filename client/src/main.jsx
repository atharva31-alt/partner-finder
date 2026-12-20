import ReactDOM from 'react-dom/client';
import { GoogleOAuthProvider } from '@react-oauth/google';
import App from './App.jsx';
import './index.css';

// Click ripple on interactive controls
document.addEventListener('pointerdown', (e) => {
  const t = e.target.closest && e.target.closest('.btn,.chip,.rb,.sl,.tabs button,.gb,.bnav a');
  if (!t || t.disabled) return;
  const r = t.getBoundingClientRect(),
    s = Math.max(r.width, r.height) * 2,
    d = document.createElement('span');
  d.className = 'ripple';
  d.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
  t.appendChild(d);
  setTimeout(() => d.remove(), 650);
});

ReactDOM.createRoot(document.getElementById('root')).render(
  import.meta.env.PF_UNCONFIGURED ? (
    <main className="main">
      <h1>Preview unavailable</h1>
      <p role="status">The staging API has not been configured. Sign-in is disabled.</p>
    </main>
  ) : import.meta.env.VITE_GOOGLE_CLIENT_ID ? (
    <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID}>
      <App />
    </GoogleOAuthProvider>
  ) : (
    <App />
  ),
);
