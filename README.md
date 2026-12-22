# Farm Trade

**A marketplace where farmers sell crops straight to buyers: listings checked by a representative, price negotiation, stock that cannot be oversold, and live chat.**

[![CI](https://github.com/deepikakanna02/farmer/actions/workflows/ci.yml/badge.svg)](https://github.com/deepikakanna02/farmer/actions/workflows/ci.yml)

**Live demo: [farm-trade-one.vercel.app](https://farm-trade-one.vercel.app).** Click **Farmer**, **Buyer** or **Representative** on the front page. No sign-up or password needed. Open two of them in different browsers to see offers, orders and messages arrive live.

The API runs on a free plan that sleeps when nobody uses it, so the first click can take up to a minute. The sample data is rebuilt every time it wakes.

![Scrolling the front page: a tomato turns and drops into its own section, then a crate of tomatoes tips into another](docs/images/scroll.webp)

A farmer (left) and a buyer (right) agree on a price. Each step shows up on the other side at once:

![A farmer and a buyer agree on a price in two browser windows](docs/images/live-deal.webp)

| | |
|---|---|
| ![Landing page](docs/images/landing.webp) | ![Farmer's home page with open tasks and a sales chart](docs/images/home.webp) |
| ![Market with search and filters](docs/images/market.webp) | ![A carrot listing with its offer form](docs/images/crop.webp) |

On a phone:

<img src="docs/images/phone.webp" width="640" alt="Three phone screens: the tomato section of the front page, a carrot listing and the offers page">

## Features

**Farmers** list crops with photos, answer offers, and follow orders and sales by month and crop.

**Buyers** search verified listings by crop or place, see how a price compares with the market, bid, negotiate and track orders.

**Representatives** verify listings or send them back with a reason, and post jobs that farmers and buyers can apply for.

- **Negotiation.** Either side can counter until someone accepts. Only the person whose turn it is can answer.
- **Orders that cannot oversell.** Accepting an offer reserves the stock in one atomic database update.
- **Live updates.** Offers, orders, reviews, applications and messages arrive over Socket.io, and the open page refreshes itself.
- **Payment.** Razorpay checkout where the server sets the amount and checks the signature. With Razorpay's free test keys, a buyer can try it without real money. Without keys the button is hidden.
- **Pages you play by scrolling.** On the front page a vegetable turns and drops from section to section and a crate of tomatoes tips into another. Inside, every page has its own colour and its own turning vegetable.
- **Accessible.** Works by keyboard, respects reduced motion, and every page is checked with axe at phone and desktop size.

## Architecture

```mermaid
flowchart LR
  web["React app<br/>Vercel"] -->|"REST, JWT"| api
  web <-->|"Socket.io, JWT"| sockets
  subgraph render["Node 22 container, Render"]
    api["Express routes<br/>validation, rate limits"] --> services
    sockets["Socket.io<br/>one room per chat and per person"] --> services
    services["Services<br/>deals, chat, notifications, statistics"]
  end
  services --> db[("MongoDB<br/>data and photos")]
  services -->|"notification, receiveMessage"| sockets
  api -.->|optional| razorpay["Razorpay"]
  api -.->|optional| brevo["Brevo email"]
```

**What happens when an offer is accepted**

1. The stock is taken with one `findOneAndUpdate` that matches only if enough is left, so two people can never buy the same crop.
2. The offer moves to accepted only if nothing about it has changed since it was read.
3. The order is created with the agreed price. If step 2 or 3 fails, the stock goes back.
4. The other person gets a stored notification, and a live one if they are online.

## Measured results

| What | Before | After |
|---|---|---|
| Chat delivery, 1,000 connections, 200 messages/s, 500 messages already in each chat (p50) | 6,493 ms | **3.6 ms** |
| Server memory in that test | 1,400 MB | **171 MB** |
| Market page with 20,000 listings (p50) | 909 ms, 9 MB | **14.9 ms, 6 KB** |
| Lighthouse mobile: performance / accessibility / best practices / SEO | 96 / 87 / 100 / 91 | **94 / 100 / 100 / 100** |
| Lighthouse desktop, same order | 99 / 87 / 100 / 91 | **100 / 100 / 100 / 100** |
| API tests | 0 could run | **101, covering 99% of lines** |
| Web tests | 0 | **42, covering 90% of lines** |
| Vulnerable production packages | 21 | **0** |

- **5,000 connections at once** with 499 messages a second: all 3,998 messages delivered, p95 6.6 ms, 286 MB. At about 1,000 messages a second one process runs out of CPU and p95 rises to 629 ms.
- **10 buyers accepting 100 kg each of a 500 kg crop at the same moment:** exactly 5 succeed.
- **On the live site:** Lighthouse mobile 97 / 100 / 100 / 100, desktop 100 in all four.

Load tests ran on one 4-core machine with server, database and clients together, so they contain no network delay. Lighthouse numbers are medians of 3 runs. Web coverage leaves out the three animation files, which need a real browser. Method and full tables: [docs/LOAD_TEST.md](docs/LOAD_TEST.md). What was broken at the start and how it was fixed: [docs/AUDIT.md](docs/AUDIT.md).

## Tech stack

| Part | Choice | Why |
|---|---|---|
| API | Node 22, Express 4 | Small, well known, and shares one process with the sockets |
| Database | MongoDB 7, Mongoose 9 | Atomic single-document updates are enough for stock, and GridFS stores the photos |
| Live updates | Socket.io 4 | Rooms, acknowledgements and reconnects, with a fallback when WebSockets are blocked |
| Login | JWT, bcrypt | The same token works for REST and sockets |
| Web | React 19, TypeScript, Vite 8 | Typed, with pages loaded on demand |
| Motion | GSAP, Lenis, a 2D canvas | Scrolling plays rendered 3D frames, so no 3D engine is downloaded. GSAP and Lenis load on the front page only |
| Pictures | Blender, from code in [`farm-market-client/art`](farm-market-client/art) | Every vegetable was modelled in 3D for this app, so there are no stock photos to license |
| Tests | Jest, Vitest, Playwright, axe | Real MongoDB in API tests, real browsers for the full trade |
| Operations | Docker, GitHub Actions, Prometheus metrics | The same images run locally, in CI and live |

## Run it

With Docker, including the database and sample data:

```bash
docker compose up --build
```

Open http://localhost:8080 and pick a demo role.

Without Docker, with MongoDB on port 27017:

```bash
cp .env.example .env        # then fill in JWT_SECRET
npm ci && npm start         # API on http://localhost:5000

cd farm-market-client
npm ci && npm run dev       # web app on http://localhost:5173
```

## Tests

```bash
npm run test:coverage                             # API, needs MongoDB
npm run loadtest -- --clients 1000 --rate 200     # chat
npm run loadtest:search                           # market page
cd farm-market-client
npm run test:coverage                             # web app
npm run e2e                                       # browser, needs the API with DEMO_MODE=on
WEB_URL=https://farm-trade-one.vercel.app npm run e2e   # the live site
```

Every pull request runs lint, type checks, all tests with coverage limits, a dependency audit, both builds, and the browser tests against the Docker Compose stack.

## API

All routes start with `/api`, need `Authorization: Bearer <token>` unless marked public, and answer `{ success, message, data }`.

| Route | What it does |
|---|---|
| `POST /auth/register`, `/auth/login`, `/auth/demo` | Public. Return a token |
| `POST /auth/forgot-password`, `/auth/reset-password/:token` | Public. Link valid for one hour, once |
| `GET /ads` | Search, filter, sort, 12 per page |
| `POST /ads`, `PATCH /ads/:id` | Farmer lists, edits or closes a crop |
| `PUT /ads/:id/verify`, `/ads/:id/reject` | Representative reviews it |
| `POST /offers`, `PUT /offers/:id/respond` | Bid; accept, counter, reject or withdraw |
| `GET /orders`, `PUT /orders/:id/status` | Follow, dispatch, receive or cancel an order |
| `POST /payments/orders/:id`, `/payments/orders/:id/verify` | Start and confirm a Razorpay payment |
| `GET /chat`, `POST /chat`, `GET /chat/:id/messages?before=` | Chats, and older messages 50 at a time |
| `GET /jobs`, `POST /jobs`, `POST /jobs/:id/apply` | Job board |
| `GET /notifications`, `GET /stats` | Inbox and figures for the home page |
| `GET /health` | Public. For the host |

Socket events: `joinChat`, `leaveChat` and `sendMessage` from the client, `receiveMessage` and `notification` from the server.

## Settings

| Variable | Needed | Meaning |
|---|---|---|
| `MONGO_URI` | yes | Local MongoDB or an Atlas connection string |
| `JWT_SECRET` | yes | Signs logins. At least 32 characters in production |
| `CLIENT_URL` | in production | Web address allowed to call the API |
| `REP_INVITE_CODE` | in production | Code for signing up as a representative |
| `DEMO_MODE` | no | `on` adds the demo logins and rebuilds their data at start |
| `BREVO_API_KEY`, `EMAIL_FROM` | no | Sends password reset emails with [Brevo](https://www.brevo.com). `EMAIL_FROM` is a sender verified there |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | no | Switches payment on. Test keys (`rzp_test_`) move no real money |
| `METRICS_TOKEN` | no | Opens `GET /metrics` for Prometheus |
| `VITE_API_URL` | for the web build | Address of the API |

## Layout

```
controllers/ routes/ validators/   HTTP: what comes in and goes out
services/                          the rules: deals, chat, notifications, statistics
models/                            data and indexes
sockets/                           live connections
tests/ loadtest/                   API tests and load tests
docker/                            the demo image: API and database in one container
farm-market-client/                the web app, with its tests in src/test and e2e
```

## Limits

- The live demo keeps its database inside the container, so new accounts and data are lost when it restarts. Setting `MONGO_URI` to an Atlas database makes it permanent without other changes.
- One server process. Several would need the Socket.io Redis adapter and a shared store for the rate limits.
- Brevo and Razorpay have been tested against stand-ins, not with real keys.
