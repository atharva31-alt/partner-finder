# Partner-Finder 4.0

[Open Partner-Finder](https://partner-finder-chi.vercel.app/) · [Browse sports guides](https://partner-finder-chi.vercel.app/sports) · [Explore the API](API.md) · [Run the tests](TESTING.md)

Partner-Finder helps recreational players find someone to play with, fill a game roster and coordinate with teammates. A player can look for a compatible cricket partner for Sunday morning or join a scheduled game with an open spot. Joining a game gives access to its group chat. Private conversations require a mutual like.

The project began during a web development internship at Unified Mentor. The original React dashboard and Express API handled accounts, invitations, filtering and game registration. Subsequent work included AI-assisted development of roster safeguards, messaging, privacy controls and automated tests.

## How a game comes together

| Player action | What the application does |
| --- | --- |
| Set up a profile | Save a photo, locality, sports, skill level and preferred playing times. Players can hide their profile from discovery. |
| Discover players | Rank eligible profiles using shared sports, skill, proximity, days and times. Cards explain the score and show approximate distance without exposing coordinates or email. |
| Organize a game | Create a future match, save an invitation for later or join an open roster. The host takes one place and is the only player who can cancel. |
| Coordinate with teammates | Participants can read and post in the game chat, including after kickoff. The API stops accepting new players once the game begins. |
| Message a connection | Mutual likes open a private conversation with paginated history, unread counts, read receipts and retry support. |

## Three engineering decisions

### Who gets the last spot?

A game has five players and six places. Two people tap **Join** before either screen refreshes. Checking the roster in the browser would let both see the last place as available.

The [match route](server/routes/matches.js) uses one atomic MongoDB `findOneAndUpdate`. The filter requires a future start time, an absent player ID and a roster smaller than the configured capacity. The update adds the caller with `$addToSet`. Once the first write fills the roster, the second request no longer matches. A follow-up read explains why a join failed.

A single document is enough for a join. Cancelling a game also removes its group messages, so that operation uses a transaction. The [architecture notes](ARCHITECTURE.md) explain how cancellation and concurrent messages interact.

### What happens when a message is retried?

A server can save a message even if the response never reaches the sender. The [private messaging API](server/routes/social.js) uses a unique compound index on conversation, sender and client-generated message ID (`nonce`). Retrying with the same ID cannot create a second copy. The [inbox](client/src/Messages.jsx) polls every four seconds while open, so delivery can take a few seconds.

Blocking removes both players’ access to the conversation. Old messages remain stored. Unblocking requires two fresh likes to start a new, empty conversation. Membership in an existing group game is separate.

### How much of the player pool is ranked?

[Discovery](server/routes/users.js) filters out the current player, prior decisions, existing connections, hidden accounts and blocks in either direction. It scores up to 200 candidates and returns up to 30 ranked cards. This bounds scoring work per request. A better match outside the candidate pool can be missed.

## Architecture and access control

- **Web client** — React and Vite on Vercel. The build renders the public homepage and sports guides as HTML. Visitors can read the guides without waiting for the API. See [search visibility and performance](SEO.md).
- **REST API** — Node.js and Express on Render. [Authentication](server/routes/auth.js) supports password login and Google ID token verification. Protected requests use revocable JWT sessions. The server validates inputs with Zod and applies request and login limits.
- **Storage** — MongoDB Atlas through Mongoose. Roster membership controls access to game chats. Private messages use separate connection records. The server decodes uploaded profile images and converts them to WebP.

See the [security model](SECURITY.md) and [scope of security checks](SECURITY_AUDIT.md) for restrictions and remaining risks.

## Run locally

Use Node.js 24 and a development MongoDB 8 replica set or a dedicated Atlas development database. Transactions require a replica set. Run these commands from the repository root.

~~~sh
npm ci --prefix server
npm ci --prefix client
~~~

Copy [server/.env.example](server/.env.example) to `server/.env` and [client/.env.example](client/.env.example) to `client/.env`. Keep both files private.

| File | Local settings |
| --- | --- |
| `server/.env` | Set `MONGO_URI` to the development database and generate an independent `JWT_SECRET` from at least 32 random bytes. Keep port 5000, development mode, direct access with zero trusted proxy hops and `CLIENT_URL=http://localhost:5173`. |
| `client/.env` | Keep `VITE_API_URL=/api` for the Vite proxy. |
| Optional Google sign-in | Use the same web client ID for server `GOOGLE_CLIENT_ID` and client `VITE_GOOGLE_CLIENT_ID`. Password registration works without Google. |

Run `npm run dev --prefix server` and `npm run dev --prefix client` in separate terminals. Open [localhost:5173](http://localhost:5173). Keep test data and credentials separate from production.

## Demo with two browser profiles

1. Register each player, add sports and playing times, then check the compatibility breakdown in Discover.
2. Host a future game in Matches. Save and join it with the second account. Send a group message from the game card.
3. Like each other and open Messages. Send a private message and open the other inbox to see the unread count and read receipt.
4. Block a test player. Both lose access to the private chat. Unblock under My Profile → Blocked players. A new mutual like starts an empty chat. Existing messages are retained on the server. Shared game rosters and chats remain available after kickoff.

## Verify the behavior

~~~sh
npm run lint --prefix server
npm test --prefix server
npm test --prefix client
node scan.mjs
npm run journey --prefix client
~~~

The API suite uses a disposable MongoDB replica set and covers simultaneous final-slot requests, duplicate joins and authorization. The client test command runs lint, a production build and SEO checks. The Playwright journey exercises two accounts and saves screenshots. Google sign-in uses a test fixture. See [browser prerequisites and test coverage](TESTING.md) before running the journey.

[Deployment and rollback](DEPLOYMENT.md) · [Change history](CHANGELOG.md)

## Attribution

React Bits StarBorder by David Haz is used for the secondary sign-in action under the [included license](client/public/react-bits-license.txt). [Official source](https://github.com/DavidHDev/react-bits/tree/main/src/content/Animations/StarBorder).
