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

Chat authorization, message insertion and cancellation are separate operations. Concurrent cancellation can leave an orphan message. A transaction or reconciliation job would add operational complexity.
