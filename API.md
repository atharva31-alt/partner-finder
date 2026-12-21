# JSON API

Prefix every path with /api. Send Content-Type application/json for bodies. Protected calls require Authorization: Bearer <token>. Most errors use {"message":"..."}. Typical statuses are 400 invalid input or full roster, 401 invalid session, 403 forbidden, 404 missing, 409 conflict, 413 oversized body, 429 temporary request limit and 500 unexpected failure. Success is 200 unless marked.

## Public

| Method and route | Input | Result |
|---|---|---|
| GET /health | none | {ok:true} |
| POST /auth/register | name, username, email, password, optional locality and skill | 201 {token,user} |
| POST /auth/login | identifier (username or email) or email, password | {token,user} |
| POST /auth/google | credential (Google ID token) | {token,user}, 503 if disabled, 409 identity conflict |
| GET /auth/username-available?u=alex | proposed username | available and optional reason |

Usernames start with a letter and contain 3–20 letters, digits or underscores. Reserved names are rejected. Registration requires at least six characters and at most 72 UTF-8 bytes for bcrypt.

## Protected

| Method and route | Input and result |
|---|---|
| GET /auth/me | {user} |
| PATCH /auth/username | username → {user} |
| PATCH /users/profile | subset of name, age (13–100 or null), bio, locality, skill, sports, playTimes, days, lat and lng or clearLocation → {user} |
| GET /users/discover?limit=20 | up to 30 cards in {users,profileIncomplete} |
| POST /users/swipe | to (player ID), action like or skip → matched, connectionId and optional user |
| GET /users/connections | newest 100 before filtering blocked players, array of id, since and user |
| POST /users/block/:id | block and remove connection → {ok:true} |
| GET /matches | array ordered by time, future only, limit 1–100, before accepts the last returned ID to continue |
| POST /matches | example below → 201 populated match |
| POST /matches/:id/join | no body, returns match even for existing member |
| POST /matches/:id/leave | no body, returns match, host receives 400 |
| DELETE /matches/:id | host only → {ok:true} |
| GET /matches/:id/messages | members only, newest 200 in chronological order |
| POST /matches/:id/messages | member text of 1–1000 trimmed characters → 201 message |

Example POST /api/matches body (choose a future timestamp)

~~~json
{"title":"Doubles","sport":"Tennis","venue":"Court 2","time":"2030-06-05T11:00:00Z","slots":4,"skill":"Beginner","description":"Bring a racket"}
~~~

Slots include the host (2–30, default 6). Skill defaults to Intermediate. Beginner and Advanced are also valid. Use the returned _id for match routes. Host and players include name and avatar. See server/utils/constants.js for profile choices.

## Version 4 additions

All require authentication. IDs are lowercase, 24 hexadecimal characters. Send only listed fields. Text fields reject angle brackets. New passwords require at least 12 characters and at most 72 UTF-8 bytes. Existing hashes still work.

| Request | Contract |
|---|---|
| POST /auth/logout | Invalidate all sessions, 204 |
| POST /auth/password | current and password, returns replacement token |
| PATCH /users/profile | Also accepts hidden boolean |
| GET /social/inbox | Recent connections with name, username, last text, time and unread count |
| GET /social/:id/direct | Connection ID, optional before message ID, last 30 in ascending sequence |
| POST /social/:id/direct | text (1–1000), nonce (UUID reused on retry), returns stored message |
| POST /social/:id/read | through (positive sequence), 204 |
| POST /social/:id/save | Match ID, saved boolean, returns self |
| GET /social/:id/player | Player ID, sports, availability, mutual names and recent games |
| POST /social/:id/report | Player ID, reason (3–400), 201 |
| POST /social/avatar | Raw JPEG or PNG, matching Content-Type, up to 3 MiB, 16 MP and 6000 px per side, returns self |

GET /matches/rooms lists only games the caller belongs to, including started games. Each page has up to 100 room summaries with title, sport, time, count and _id. For the next page pass before equal to the last _id. Upcoming matches remain separate.

POST /users/block/:id revokes both players’ access, retires the connection and clears pair decisions. GET /users/blocked returns the caller’s own blocked list with only _id and username. POST /users/unblock/:id returns 204 and clears only the caller’s block. New mutual likes start a new room. Previous messages remain inaccessible through the app.

 Profile hiding leaves existing connections and roster information available.
