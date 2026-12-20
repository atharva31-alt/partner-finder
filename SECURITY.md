# Security boundaries

Keep server secrets outside Git. Use a separate random JWT_SECRET and least-privilege database account per environment. VITE_ settings are public. CLIENT_URL accepts comma-separated browser origins. CORS is not authorization. Serve over HTTPS.

Passwords are hashed with bcrypt cost 10. Login explicitly selects the normally hidden hash. JWT middleware verifies HS256, expiry and ID shape. A token is signed, not encrypted. Logout clears local storage. There is no per-token revocation or account lookup on every protected request. Script injection could expose tokens. Avoid untrusted HTML.

Set GOOGLE_CLIENT_ID and VITE_GOOGLE_CLIENT_ID to the same web client ID. Google login checks the configured audience, verified email and subject. A matching email alone cannot link a new identity. Password-only accounts must keep using their original login. Explicit linking would require fresh proof of account ownership.

Chat requires roster membership. Only hosts cancel. Blocking applies to discovery and connections, not shared game rooms. Location is rounded and distance can still reveal approximate proximity. The swipe limiter is process-local. Add proxy-aware throttling to sign-in and registration before wider adoption. Existing six-character minimum is retained for compatibility.

Report issues privately to the repository owner with a minimal synthetic reproduction. Omit tokens, credentials, player data and connection strings. Rotate compromised credentials through the hosting provider.
