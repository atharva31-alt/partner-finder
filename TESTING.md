# Reproduce validation

Use Node 24 and install both lockfiles with npm ci. Tests start disposable, single-member MongoDB 8.2.11 replica sets on loopback. The first run downloads the binary. No Atlas account or production secrets are needed.

~~~sh
npm run lint --prefix server
npm test --prefix server
npm test --prefix client
npm audit --prefix server
npm audit --prefix client
node scan.mjs
npm run journey --prefix client
~~~

The client test script lints and builds. The separate journey script uses installed Chrome on Windows. On Linux run npx playwright install --with-deps chromium inside client first. Keep port 5197 free. Vite loads no project environment files for this test. External fonts are stubbed. The browser uses a simulated Google SDK response and the real token verifier with a disposable test signing key. Server tests also cover wrong audience, issuer, signature and expiry.

Local evidence on 20 December 2026 included 20 API tests, both lints, the Vite production build, dependency audits and secret pattern scan. Playwright ran registration, login, validation errors, creation, saving, joining, group chat, leaving, profile editing, two uploads, guide replies, public profile views, mutual likes, direct replies, alerts, post-kickoff game chat, blocking, unblocking and a signed Google fixture. The journey also checks the missing-API preview state and tests a Vite build against a separate loopback API with CSP and CORS enabled. It measured page width and saved PNGs under client/test-results. Registration and messaging use desktop and small mobile contexts. Inbox snapshots additionally cover 390, 768 and 1024 px. A forbidden poll after blocking is an expected denial.

GitHub Actions repeats these checks and saves the PNGs. Separate staging smoke tests are needed for actual Google accounts, external fonts, reverse proxy IPs, provider headers, network latency and browser notification permission.
