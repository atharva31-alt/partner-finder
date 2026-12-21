# Partner-Finder 4.0 security checklist

Scope covers disposable localhost MongoDB, synthetic accounts, the client build and reachable Git history. Evidence comes from server/test/api.test.js, client/journey.mjs, scan.mjs and source review. PASS applies only to the stated check. No production attacks or live database tests.

| # | Scenario | Result | Evidence |
|---|---|---|---|
| 1 | Admin URL | PASS | Strict inputs test returned 404 for /admin and /api/admin. No admin route or role. |
| 2 | Resource IDs | PASS | Non-host cancellation and outsider conversation reads and sends returned 403. |
| 3 | Browser keys | PASS | Build scan found no recognized secrets. Client environment references are API URL and public Google ID. |
| 4 | Price editing | NOT APPLICABLE | Route and model review found no prices or checkout. |
| 5 | Negative quantities | PASS | Negative, fractional and 31-slot requests returned 400. |
| 6 | Fake payments | NOT APPLICABLE | No payment provider, transaction routes or purchase records. |
| 7 | Duplicate actions | PASS | Simultaneous joins retained one roster entry. Repeat like retained one room. Concurrent same-nonce sends left one message. |
| 8 | Role at signup | PASS | Registration with role returned 400. User schema has no admin field. |
| 9 | Login guessing | PASS | Ninth failed login alternating username and email returned 429. Expired JWT returned 401. No OTP flow. |
| 10 | Prompt injection | NOT APPLICABLE | Bot.jsx selects static replies by regex. Browser received the expected join instructions. No model, tools or server calls. |
| 11 | Script markup | PASS | Registration username, biography, game announcement and direct message containing markup returned 400. |
| 12 | Non-photo uploads | PASS | Plain bytes and truncated PNG signature returned 415. Valid image returned WebP and left another account unchanged. |
| 13 | Environment files | PASS | git check-ignore covers both .env paths. History contains example files only. Pattern scan reviewed historical template values. |
| 14 | Database queries | PASS | Object login identifier, operator-shaped query and profile blocked field returned 400. Outsider access denied. |

The scanner recognizes common key formats and assignments. It cannot rule out arbitrary embedded secrets, external deployment settings or unreachable Git objects. No confirmed leaked key was found. See SECURITY.md for remaining privacy and abuse limitations.
