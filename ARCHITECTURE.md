# Request paths

~~~mermaid
flowchart LR
  R[React on Vercel] -->|Axios JSON and bearer token| E[Express on Render]
  E --> A[Auth routes]
  A -->|Verify ID token| G[Google]
  E --> J[JWT middleware]
  J --> M[Matches and chat]
  J --> U[Profiles and discovery]
  U --> S[Compatibility scoring]
  M --> D[(MongoDB via Mongoose)]
  U --> D
  A --> D
~~~

App.jsx tracks the session and hash route, refreshes matches every 20 seconds and passes actions to child views. Messages.jsx polls every four seconds while open. api.js supplies the API base URL and bearer header.

server.js loads environment variables and connects before listening. app.js assembles CORS, JSON parsing, routes and error handling without opening a socket on import. Express 4 uses express-async-errors to forward rejected route promises.

## Data and invariants

- User has unique email and sparse unique username and Google ID. Missing optional identities do not occupy a unique value. publicUser builds the account response. Discovery cards expose an approximate distance, excluding coordinates and email.
- Match embeds a bounded array of player IDs. The host consumes one place. A time index supports the list. Join compares array length to capacity and excludes the caller inside findOneAndUpdate. A failed predicate triggers a read to distinguish missing, already joined and full. Leave uses $pull with a host exclusion. No cross-document transaction is necessary for these writes.
- Message references a match and sender. The compound index supports match equality then descending timestamp and ID. Reverse the limited result for display. Existing databases may retain the previous single-field index. Review query plans before any cleanup.
- Swipe has a unique directed pair. Connection stores the sorted pair as a unique key and indexes users for membership queries. A repeated skip cannot become a like through a retry. Discovery excludes prior decisions, connections and blocks, then scores up to 200 candidates on sport, skill, proximity, time and day. The sample may omit better candidates elsewhere.
- A lean query returns plain objects for read-only views. It avoids constructing full Mongoose documents. No latency improvement has been measured.


## Consistency and storage

MongoDB transactions require a replica set. A group send writes the matching roster document and inserts its message together. Host cancellation removes the match and its messages in a transaction. The shared document serializes both operations.

Private chats use a Connection ID. The server checks both membership and block state. Incrementing the connection sequence orders sends. A unique index on room, sender and nonce makes a repeated submission return the same message. Blocking atomically retires the connection and both swipe decisions. Private messages stay tied to the retired room, outside the inbox, history and read-receipt APIs. Pair decisions and blocking take user write locks in sorted ID order. Unblocking never restores prior permission. Game chat uses a separate membership query without a start-time cutoff. An inbox poll every six seconds retrieves recent conversations. The selected thread polls every four seconds and pages backward by sequence. Read means the conversation was open in a visible browser tab through that sequence.

Recent activity combines game announcements and mutual connections. User records hold saved game IDs, a hidden flag and a small WebP photo. Game history reflects current roster records, which cannot prove attendance. Reports are private database records. The sports guide uses local keyword rules only.

Polling costs grow with active tabs. Inbox and connection lists currently stop at 100, public history at 20 and group chat at 200. Match pages use time and ID for stable order. The client loads all upcoming pages. At larger scale move search to the API and avoid embedding repeated avatars in roster responses.
