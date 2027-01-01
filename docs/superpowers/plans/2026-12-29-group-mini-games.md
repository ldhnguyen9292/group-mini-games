# Group Mini Games Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Vietnamese party web app where people scan a QR to play Bingo Tết 2027 and a 1 vs 1 IQ race.

**Architecture:** One Node process serves static files and a WebSocket. The server owns all state; on every change it sends each connection a complete view built for that viewer. A `Room` holds people and connections; each game is a separate module behind one interface.

**Tech Stack:** Node 22, `ws`, `qrcode`, `node:test`, plain HTML/CSS/JS with no build step.

**Spec:** `docs/superpowers/specs/2026-12-29-group-mini-games-design.md`

**Execution:** native, in this session (the user said to go ahead).

## Global Constraints

- All UI copy in Vietnamese. Only two runtime dependencies: `ws`, `qrcode`.
- One server instance; port from `PORT`, default 3000. No database.
- Room code 4 characters; names at most 16 characters, duplicates get a numeric suffix; rooms expire after 2 idle hours.
- Bingo: 5×5, B 1-15, I 16-30, N 31-45, G 46-60, O 61-75, no free cell, 3 s reveal, rows and columns only, 100 people maximum.
- IQ: 10/15/20 questions (default 15), 30 s each, 4 s reveal, bank of at least 120 across 8 categories.
- Anything secret (pending bingo number, correct answer, opponent's choice) never leaves the server early.

## Review Focus

1. An answer that arrives after its question closed must not count for the next question (Task 3).
2. Double-tapping XỔ SỐ must draw one number (Task 2).
3. A name containing HTML must show as text on every screen (Task 5).
4. Server restart mid-Bingo: same cards and called numbers return (Task 4).
5. A disconnected person must not be picked for an IQ pair (Task 3).

## Interfaces

Game module: `createX(ctx)` returns `{ join(id), host(action, msg), player(id, msg), view(viewerId|null), snapshot(), restore(data), stop() }`.
`ctx = { now(), later(fn, ms) -> cancel(), changed(), changedFor(id), rng(), name(id), online(id), ids() }`. Viewer `null` is the big screen.

Client to server: `create{mode,name}`, `join{code,name}`, `resume{code,token}`, `restore{snapshot}`, `host{a,...}`, `play{a,...}`, `ping`.
Server to client: `welcome{code,token,id,host,mode,joinUrl}`, `state{...}`, `snapshot{data}` (host only), `error{code,msg}`, `pong`.

## Tasks

### Task 1: Question bank and comments
**Files:** `server/questions.js`, `server/comments.js`, `test/questions.test.js`
- [ ] Test: at least 120 entries, 8 categories with at least 15 each, 4 distinct options, non-empty explanation, unique text, some with `svg`.
- [ ] Write `QUESTIONS: {id,cat,q,options[4] (index 0 correct),why,svg?}[]` and `verdict({correct,total,outcome,margin,rng}) -> {title,line}`; run tests; commit.

### Task 2: Bingo rules
**Files:** `server/games/bingo.js`, `test/bingo.test.js`
- [ ] Tests: column ranges; 100 distinct cards; number hidden until 3 s; double draw is one number; no repeats across 75; row and column win, diagonal does not; simultaneous winners; mark only called numbers; late joiner waits; continue skips earlier winners; snapshot round-trip.
- [ ] Implement; run tests; commit.

### Task 3: IQ rules
**Files:** `server/games/iq.js`, `test/iq.test.js`
- [ ] Tests: needs two online people; view has no answer before reveal; both answered advances early; timeout counts wrong; late answer ignored; choice is final; time tiebreak; draw; no repeats until the bank runs out; new pair rotates the queue and skips offline people.
- [ ] Implement; run tests; commit.

### Task 4: Rooms and server
**Files:** `server/room.js`, `server/index.js`, `package.json`, `render.yaml`, `test/server.test.js`
- [ ] Tests over real sockets: join by code; duplicate name; non-host cannot control; phone host has a card; resume returns the same card; switching game keeps everyone; restore after restart; malformed messages do not crash; path traversal refused.
- [ ] Implement; run tests; commit.

### Task 5: Client
**Files:** `public/index.html`, `public/style.css`, `public/js/{app,net,ui,sound,art,bingo,iq}.js`
- [ ] Home, join, lobby with QR, bingo and IQ views for screen, player and phone host.
- [ ] Drive with a real browser: one screen plus phones, reload mid-game, server restart, HTML in a name, 375 px width; look at the screenshots; commit.

### Task 6: README, review and push
- [ ] README in Vietnamese: run locally, deploy to Render, rules, add a game. Fresh reviewer on the whole branch, fix findings, push `dev`.
