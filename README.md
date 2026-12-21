# 🥗 Party Tools

A real-time party app — a chaotic **duck race**, a guessing game and a
**wheel of fortune** — where every browser window is synced live over the **Nostr**
protocol. No server of your own needed: a free public relay is the message bus.

When someone joins they pick a name and an emoji, and every connected client
hears about it instantly.

## ✨ Features

- **Join with a name + emoji** — broadcast to everyone; a toast pops and the
  online list updates live (15s heartbeats prune stale users).
- **Duck Race** — the host names 2-12 ducks and each gets a random look. The race
  takes about 20 seconds and draws a handful from 16 everyday events (UFO kidnappings, naps, speeding
  tickets, an angry goose…). Bad luck finds the leaders, good luck finds the
  stragglers, so finishes are close and the lead keeps changing. Every duck has the
  same chance of winning. About 1 race in 20 has a **Golden Duck** that nearly always
  wins, and about 1 in 8 has a duck fall down a hole and out of the race.
- **Rooms + invite code** — a room code is a date plus 1-3 letters or digits, like
  `21-12-2026#VEG` or `21-12-2026#1`, so anyone can make one up. In links it is
  written `?room=21-12-2026-VEG`. Copy the invite link to bring friends in; only people with
  the same code sync together. Type a friend's code to switch rooms, or show the
  invite as a **QR code** to scan (drawn locally by a small WASM encoder).
- **Who Am I?** — players sit around a table and each secretly writes a name for
  the player on their left. You see everyone's name except your own. On your
  turn ask questions, then **End turn**, or **hold** "I got it!" once you've
  guessed right — everyone else keeps going. The host sets how many rounds.
- **Know Your Friend** — a full-screen guessing game. Everyone answers the same 5
  questions about themselves (drawn from 30), then the answers come up one by one without
  a name and you have 15 seconds to pick who wrote each. Join any time, or just watch. Ends
  with a leaderboard and everyone's guesses.
- **Party Awards** — a full-screen awards night. The host picks who can win (everyone
  in the room, plus names typed by hand) and which of 16 ready-made or home-made awards
  to give. Everyone gets a notice, votes once per award, and when all votes are in the
  host reveals the winners one by one. The summary shows how many votes each person got in
  every category and who cast them; the host can hide the voters. Equal votes share the award.
- **Wheel of Fortune** — spin and everyone lands on the **same segment**,
  announced only after the wheel stops. Give a prize a number (3 Gems, 2 Stars) and
  it leaves the wheel once they're all won.
- **English and Thai** — switch with the button at the top right. Text lives in
  `src/th.ts`, keyed by the English, and a missing translation fails the type check.
- **No server to run** — just `npm run dev`.

## 🧠 How the sync works (the interesting part)

Nostr is just an append-only pub/sub, so raw event streams don't give you
"shared state". This app flips that:

- Messages are broadcast on free relays, tagged `<VITE_GAME_TAG>:<ROOM>`. Everything a
  late joiner has to replay (game moves, wheel spins, votes, calendar notes) uses the
  regular kind `7331`, which relays store in full. "I'm online" pings (`31338`) and
  races (`31339`) use kinds where relays keep only each person's latest message.
- **Names**: those pings carry each person's current name, and games look it up there
  (`src/people.ts`), so a rename shows everywhere, even in games already running.
- **Lost signal**: a message no relay has confirmed is kept and sent again, and a phone
  that reconnects fetches the whole room again, page by page if it's long.
- **Only the *input* is sent**, not the animation state.
  - The duck race broadcasts the duck names and a **random seed**. Each client runs
    the same simulation (`src/duckRace.ts`) from that seed, so every screen shows
    **identical** positions, events and results without ever sending positions over
    the wire. Races use their own kind (`31339`), so other actions can't replace them.
    Raise `RACE_VERSION` when changing the rules, so outdated pages ask for a refresh.
  - The wheel broadcasts the spin; the landing segment is derived
    deterministically from that event's Nostr `id`, so all clients rotate to
    the same outcome.
- **Replay**: a freshly-joining client replays recent events and reconstructs
  the current race / wheel position, without animating anything that happened
  before it arrived.

### Relay set

Events publish to and are subscribed from several free public relays, so any
two clients sharing at least one relay stay in sync:

```
wss://nos.lol   (primary)
wss://relay.primal.net
wss://nostr.mom
wss://nostr-01.yakihonne.com
```

You can add your own **backup relays** from the UI (saved to localStorage). If
one relay goes down, reconnection is automatic and the others keep sync alive.
All outgoing saves (calendar notes, user, relay list, theme) are written to
localStorage first, then published, so nothing is lost when a relay fails.

## 🚀 Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:5173` in two browser windows (same or different
machines), join as different users, host + start a race and spin the wheel —
both windows show the same race outcome and wheel result.

Other scripts: `npm run build` (production build), `npm run preview`.

## 🛠 Stack

Vite · React 18 · Tailwind CSS · framer-motion · [`nostr-tools`](https://github.com/nbd-wtf/nostr-tools)
