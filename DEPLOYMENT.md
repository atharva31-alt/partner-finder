# Partner-Finder 4.0 release runbook

## Release decision

Hold production. The read-only review on 20 December 2026 found VITE_API_URL scoped to Vercel Production only and VITE_GOOGLE_CLIENT_ID scoped to Preview and Production. Both Render web services followed main with automatic deploys. Only partner-finder-api uses the server root. Neither is isolated staging. Its directly listed variables included CLIENT_URL, GOOGLE_CLIENT_ID, JWT_SECRET and MONGO_URI. Render omits linked environment groups and variable values. Verify those in the dashboard.

The preview deliberately shows a configuration notice until an API origin is supplied. A missing production API URL fails the Vercel build. Local development defaults to /api. No credentials or live data are needed for the automated checks.

## Staging

1. Record the reviewed PR head SHA and verify the push and PR checks. Reproduce TESTING.md on Node 24. Align provider runtime versions with CI or repeat tests on the deployed versions.
2. Create a dedicated staging Atlas database on a replica set with a separate least-privilege user. Use synthetic players only. Do not clone production secrets or customer data. Confirm transactions and unique indexes on connection pairs, directed swipes and private room/sender/nonce, plus counter TTL.
3. Provision an isolated Render web service from the reviewed branch and server directory. Build with npm ci and start with npm start. Set NODE_ENV=production, the staging MONGO_URI, an independent JWT_SECRET generated from at least 32 random bytes, CLIENT_URL containing the exact HTTPS preview origin with no trailing slash, and the staging Google web client ID in GOOGLE_CLIENT_ID. Let Render supply PORT.
4. Verify the forwarding topology with the service owner before setting TRUST_PROXY_HOPS. Render startup requires an explicit verified integer from 1 to 3. Local direct access uses 0. Count trusted proxies from the app outward, confirm the edge sanitizes forwarding headers, and check that every path has the same length. Stop if a shorter or untrusted route exists. Do not guess a hop count. See [Express proxy guidance](https://expressjs.com/en/guide/behind-proxies.html).
5. In Vercel set Preview variables specifically for codex/partner-finder-4. Use VITE_API_URL equal to the staging HTTPS origin, optionally ending in /api, and VITE_GOOGLE_CLIENT_ID equal to the backend Google client ID. Keep system environment variables enabled so VERCEL_ENV identifies the deployment. Enable the exact stable preview JavaScript origin in the Google web client. Redeploy the client from the same SHA. Vite embeds the origin at build time.
6. Confirm /api/health returns 200 on staging. Inspect the page response for frame-ancestors 'none' and same-origin-allow-popups. Inspect the head meta CSP for the staging origin under connect-src and Google Identity script, frame and connection permissions. Verify browser requests reach staging only. Check allowed CORS preflight and disallowed origin rejection. Review [Google Identity setup](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid).
7. With a dedicated staging Google test account, complete the popup, verify the account and sign out. Repeat sign-in and verify account continuity. Also test password login. Do not record tokens or identity data. From two independent networks on isolated staging, check separate rate budgets using the public username availability endpoint. Within a fresh minute the first IP reaches 429 after 40 checks while the other still succeeds. Verify recovery in the next window. Avoid shared test traffic. Do not run this on production.
8. Confirm a started game disappears from upcoming matches, rejects new joins and retains chat for members. Verify private chat disappears for both players on block. Unblock, confirm no old messages or receipts return, and confirm only two new likes open a fresh room. Record evidence. Decide who can access retained data and approve retention duration, deletion and report handling before launch.

## Production after explicit approval

1. Require successful staging evidence, green CI for the exact commit, approval to merge and separate authorization for any live database actions. Record both current deployment IDs, configuration and rollback owners. Take a verified backup before schema or index work.
2. Coordinate the main-branch deploy triggers so the API can ship first. Verify production origins, runtime, independently verified proxy depth, production signing key, Atlas replica-set support and matching production OAuth IDs. Verify the Vercel Production API origin. Preserve the existing service and DNS. Never promote a preview bundle carrying staging values.
3. Deploy the approved server revision. Verify health and startup, then build and release the same client revision with Production settings. Existing sessions require sign-in again. The changes are additive and require no bulk rewrite. Mongoose can create indexes and collections on startup. Review permissions and index impact before enabling traffic.
4. Check the public page, header policy and aggregate errors, latency, sign-in failures and 429 rates. Use only approved test accounts for any write checks. Halt on unexpected cross-environment calls, authorization failures, proxy pooling or transaction errors.

## Rollback

Stop further rollout, restore the previous client and API artifacts and their matching configuration, and rotate the signing secret under the approved incident procedure. Earlier versions lack session revision checks. Preserve new collections and backups. Never drop retained messages, replay old permissions or restore over live writes without an approved recovery plan.
