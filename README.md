# Partner-Finder 4.0

Partner-Finder helps recreational players find sports partners, organize local games and stay in touch with teammates.

[Visit Partner-Finder](https://partner-finder-chi.vercel.app/) · [Browse sports guides](https://partner-finder-chi.vercel.app/sports)

## Find someone to play with

Finding another cricket player is only part of the challenge. You might also need someone nearby who plays at a similar level and is free on Sunday mornings.

Players can add a profile photo, preferred sports, skill level, locality and weekly availability. **Discover** suggests players and explains what they have in common, including shared sports and overlapping playing times. It shows approximate distance while keeping email addresses and precise coordinates off discovery cards.

## Organize a game

- **Host a game.** Schedule a match and set the total number of players, including yourself. The roster stays within that limit even when two people try to claim the last spot at once.
- **Find a game.** Browse upcoming matches by sport, save interesting games for later or join one with an open spot.
- **Manage plans.** Players can leave a game if their plans change. Hosts can cancel games they organize. Once a game starts, the roster closes to new players.

## Stay in touch

**Game chat** gives everyone on the roster a place to coordinate. Teammates can agree on a meeting point, decide who brings equipment and keep talking after the game starts.

**Private messaging** opens when two players like each other. The inbox supports conversation search, unread counts and read receipts. Retrying a message after a connection issue won’t create a second copy.

## Privacy and player controls

Players can hide their profiles from discovery, report concerns and block or unblock other players. Blocking makes the previous private conversation unavailable to both people. The messages remain stored. After unblocking, both players must like each other again to start a fresh conversation. Shared game chats remain separate.

## Architecture

Partner-Finder separates the screens players use, the rules that govern each game and the records shared across devices.

```mermaid
flowchart LR
    UI["React interface"] <--> App["Node.js and Express"]
    App <--> DB[("MongoDB")]
```

| Layer | Responsibility |
| --- | --- |
| **Interface · React and Vite** | Presents player recommendations, match cards, rosters and conversations in layouts that adapt to phones and laptops. |
| **Application · Node.js and Express** | Ranks compatible players, manages game participation and keeps group conversations separate from private messages. |
| **Data · MongoDB and Mongoose** | Stores player preferences, games, rosters, connections and message history so players can pick up where they left off. |

The public sports guides are built as standalone pages. Visitors can read them without waiting for the game and messaging services to respond.

### How the layers work together

Suppose two players see one spot left in a Sunday cricket game. Both screens show the same opening, but only one player can take it. The application checks the current roster and records the successful join in a single database operation. The confirmed player joins the group chat, and the other player sees that the game is full.

## Project development and testing

Partner-Finder started with sports invitations and game registration. Later releases added compatibility rankings, private conversations and controls for profile visibility and blocking.

Automated tests cover competing requests for the last spot, duplicate registrations and who can read each conversation. Browser tests follow two players through finding a game, joining it and exchanging messages. Layout checks cover phone, tablet and laptop screen sizes.

## Attribution

React Bits StarBorder by David Haz is used for the secondary sign-in action under the [included license](client/public/react-bits-license.txt). [Official source](https://github.com/DavidHDev/react-bits/tree/main/src/content/Animations/StarBorder).
