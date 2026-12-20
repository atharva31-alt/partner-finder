# Verification

Use Node 24 and install both locked dependency trees as described in README. From the project root run

~~~sh
npm run lint --prefix server
npm test --prefix server
npm test --prefix client
npm audit --prefix server
npm audit --prefix client
~~~

Node's test runner imports app.js without dotenv or the production listener. Supertest makes HTTP requests. mongodb-memory-server-core downloads a verified MongoDB 8.2.11 binary on first use and starts a temporary loopback instance. Allow network access to fastdl.mongodb.org and sufficient disk space. The server test suite generates a random signing key, disables Google and ignores MONGO_URI. Never substitute a hosted URI. The after hook disconnects and stops the disposable instance.

The race test starts two requests for a two-person game with a host. It checks one 200, one 400 and the winning identity in MongoDB. Repetition helps detect regressions. Correctness rests on the database predicate, not timing. The Google verifier is mocked to exercise identity policy without real tokens. Profile tests check privacy. Other cases exercise credential handling, malformed input, duplicate joins, leave, chat history, cancellation, swipes and blocks.

Client npm test runs ESLint and a Vite production build. It does not automate browser interactions. GitHub Actions runs both packages on push and pull request. Local execution does not prove hosted CI passes.

## Manual checks

Use two browser profiles against a disposable local database. Create a two-player game. Confirm that the second account can join and chat, leave and lose chat access. Try keyboard navigation through the invite labels. Stop the local API and check the retry notice, then restart it. Test Google separately with a development client and registered localhost origin. Never use the hosted fallback for these checks.
