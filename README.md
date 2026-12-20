# Partner-Finder

Players need enough teammates for a game and a way to coordinate after joining. Hosts publish a venue, start time and total capacity. Players browse games, join a roster and chat. A separate discovery feature connects players who both like each other.

[Deployed client](https://partner-finder-chi.vercel.app/) · [Architecture](ARCHITECTURE.md) · [HTTP API](API.md) · [Tests](TESTING.md) · [Security](SECURITY.md)

## Local setup

Use Node.js 24, npm and an empty local MongoDB 8 database. Run commands from the checkout root.

~~~sh
npm ci --prefix server
npm ci --prefix client
~~~

Copy server/.env.example to server/.env and client/.env.example to client/.env. Set MONGO_URI to mongodb://127.0.0.1:27017/partner_dev and generate a private JWT_SECRET locally with Node crypto.randomBytes(32).toString('hex'). Keep the files untracked. Use PORT=5000 and CLIENT_URL=http://localhost:5173. Leave Google settings empty unless configuring sign-in.

Start each command in its own terminal.

~~~sh
npm run dev --prefix server
npm run dev --prefix client
~~~

Check http://localhost:5000/api/health and open http://localhost:5173. Register a test account. No seed is needed. Optional npm run seed --prefix server updates sample profiles only on a local partner_dev URI without query parameters. New demo players are for display. Register separately to sign in. Vite proxies /api to port 5000 in development. If changing ports, adjust CLIENT_URL and VITE_API_URL accordingly. Restart after editing environment files.

## How it fits together

React and Axios call Express JSON routes. Mongoose maps players, matches, messages, swipes and connections to MongoDB. Password login or verified Google sign-in returns a seven-day JWT. The server checks membership separately for chat and ownership for cancellation. See [API examples](API.md).

Run npm test --prefix server, npm run lint --prefix server and npm test --prefix client. The last command lints and builds the client. See [test isolation](TESTING.md).

## Deployment and limits

The existing setup uses Vercel for client/dist (client root, npm run build), Render for the server (server root, npm ci then npm start) and an external MongoDB database. Configure the HTTPS API URL at build time and allowed client origins on the server. Production builds including vite preview fall back to the hosted API, so set VITE_API_URL explicitly for local preview. Use Node 24 and check database compatibility before rollout. CI does not deploy.

Polling is simple but introduces delay and repeat reads. Listings lack pagination, discovery ranks a sample and chat shows the latest 200 messages. A connection does not create a private chat. This personal project has no open-source license.

Author — Atharva Anand
