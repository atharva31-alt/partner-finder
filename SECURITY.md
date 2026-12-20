# Security boundaries

Use separate high-entropy signing keys and database users for each environment. Only public values belong in VITE_ variables. Never log request bodies, Authorization headers, query values, credentials, photos or private messages. Report issues privately to the owner with synthetic reproduction steps.

- New passwords use bcrypt cost 12. Sign-in supports old hashes. Google verifies audience, verified email and subject. Email alone cannot link accounts. Username availability and registration conflicts allow some enumeration.
- Eight-hour HS256 bearer tokens include a database revision checked on every protected call. Successful logout and password changes invalidate all sessions. A failed network logout only clears this tab. There is no silent refresh. Sign in again on expiry.
- sessionStorage limits persistence to the tab but remains readable by injected scripts. Authorization is explicit, with no ambient cookie authentication. HttpOnly cookies across Vercel and Render would require cross-site cookie support, credentialed CORS, CSRF checks and browser compatibility testing. Prefer a same-site API gateway before that change.
- Zod validates known inputs. Express limits JSON to 100 KiB. Sharp checks image dimensions and decodes and re-encodes pixels. React renders user strings as text. Only static icon definitions use HTML insertion. The frontend policy in client/vercel.json must match the API host.
- MongoDB TTL counters are shared between API workers. General limit 300 requests per IP per minute, 60 protected writes per account per minute. See server/guard.js for per-route limits. Login reserves one of eight attempts per account per five-minute window and refunds successful attempts. Fixed windows permit bursts at boundaries. No OTP, payment or password recovery endpoints exist.
- Blocking restricts discovery and private chat. It cannot retract copies already seen. Hidden profiles retain roster identity and connection cards. Approximate distance still conveys location information. Reports need a trusted human review process. Messages and images are stored in MongoDB without application-level encryption.

Review dependency alerts, browser policy, proxy trust and database permissions before rollout. Rotate any exposed credential through its issuer and invalidate associated sessions.
