# Partner-Finder 4.0

Find players who share your sports and availability, organize a game and coordinate privately after a mutual like. A host counts toward capacity. When two people try for the final place, the database decides who joined in a single write.

[Public site](https://partner-finder-chi.vercel.app/) · [Architecture](ARCHITECTURE.md) · [API](API.md) · [Testing](TESTING.md) · [Security](SECURITY.md) · [Checklist](SECURITY_AUDIT.md) · [Deployment](DEPLOYMENT.md) · [Changes](CHANGELOG.md)

## Public sports guides

[Browse guides](https://partner-finder-chi.vercel.app/sports) or read [SEO and performance](SEO.md) for publishing, verification and testing. The Vite build generates public HTML without database access.

## Run locally

Use Node 24 and MongoDB 8 configured as a replica set, or a dedicated development Atlas database. From the repository root run the following.

~~~sh
npm ci --prefix server
npm ci --prefix client
~~~

Copy the two .env.example files to .env in their respective directories. Follow [deployment](DEPLOYMENT.md) to configure the API. Use VITE_API_URL=/api locally. Run npm run dev --prefix server and npm run dev --prefix client in separate terminals. Visit http://localhost:5173. Registration works without Google. Never point local testing at the public API.

## Demo with two browser profiles

1. Register each player, add sports and playing times, then check the compatibility breakdown in Discover.
2. Host a future game in Matches. Save and join it with the second account. Send a group message from the game card.
3. Like each other and open Messages. Send a private message and open the other inbox to see the unread count and read receipt.
4. Block a test player. Both lose access to the private chat. Unblock under My Profile → Blocked players. A new mutual like starts an empty chat. Existing messages are retained on the server. Shared game rosters and chats remain available after kickoff.

For an automated demo, npm run journey --prefix client provisions its own temporary database and saves screenshots. See TESTING.md for browser prerequisites.

The public deployment may run an earlier version. React Bits StarBorder by David Haz is used for the secondary sign-in action under the [included license](client/public/react-bits-license.txt). [Official source](https://github.com/DavidHDev/react-bits/tree/main/src/content/Animations/StarBorder).
