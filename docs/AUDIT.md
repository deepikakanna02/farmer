# Audit

What was wrong when this work started, how it was confirmed, and what fixed it. Each item was reproduced against the original code first, and has a test.

## Security

| Problem | Confirmed by | Fix |
|---|---|---|
| Anyone could connect a socket, join any chat and read it | An anonymous WebSocket received a private message | Token checked on connect; joining checks membership |
| Clients could broadcast messages as anyone, without them being saved | `sendMessage` relayed the payload as is | Sender comes from the token; message is saved, then delivered |
| Tokens were signed with a public default secret (`secretkey`) | A forged representative token was accepted | No default; the server refuses to start without `JWT_SECRET` |
| NoSQL injection on login | `{"email": {"$gt": ""}}` logged in | Every input is type-checked before it reaches a query |
| Any buyer could read rivals' offers, emails and phone numbers | `GET /api/offers/:adId` returned them | Only the farmer sees all offers; a buyer sees their own |
| Uploaded files were stored and served as sent | An HTML file came back as `text/html` | The type is read from the file's bytes; JPEG, PNG and WebP only, 5 MB each |
| Anyone could sign up as a representative and verify their own crops | Sign-up accepted the role | Invite code, required in production |
| One-character passwords; a password reset left old sessions valid | Sign-up and reset accepted them | 8 to 72 characters; a reset logs out every device |
| "Forgot password" revealed which emails exist when the mail server failed | 500 for real accounts, 200 otherwise | Same answer in every case |
| 21 vulnerable production packages, 4 critical | `npm audit` | 0 |

## Bugs

| Problem | Fix |
|---|---|
| The test suite could not start (missing setup file), and tested routes that did not exist | New suite against the real API |
| Chat was not real-time: the web app had no socket client | Live messages over Socket.io |
| Offers accepted negative prices, missing listings and unverified listings | Validated |
| An accepted offer could be changed to rejected | The update only matches pending offers |
| Double clicks created duplicate offers, applications and chats | Unique indexes |
| A general chat reopened an unrelated chat about a listing; you could chat with yourself or nobody | One key per pair and listing; checks |
| Buyers could open unverified listings by id | 404 |
| Invalid ids, broken JSON and database errors came back as 500 with internal messages | 400, 404 or 409 with a readable message |
| Login failed if the email was typed in different letter case | Emails are compared in lower case |
| 100 requests per 15 minutes for the whole API, shared by everyone behind a proxy | 1000 per visitor, 30 for login routes |
| Shutdown closed the database while requests were still running | Server closes first |
| Photos were lost on every deploy, and the form had no way to add one | Stored in MongoDB GridFS; photo picker added |
| The API address and the reset link were fixed to `localhost` | `VITE_API_URL`, `CLIENT_URL` |
| Buyers had no link to their offers; load errors were hidden; expired sessions left a broken page | Fixed in the web app |
| The landing page showed made-up numbers (5,000+ farmers, 24 states) | Removed |

Dead files removed: `vercel.json` (pointed at a missing file), `express-server/`, `setup.js`, `routes/index.js`, `err.log`, three unused components and the Vite starter images.

## Feature review

Every feature was checked from the screen to the database.

| Feature | Found | Now |
|---|---|---|
| Offers | No quantity, no reply except yes or no, and "accepted" led nowhere | Counter-offers, withdrawal, and an order with reserved stock |
| Payments | No screen used them. The browser chose the amount, and a receipt for one order was valid for any other | Tied to an order; the amount comes from the database. Switched off until Razorpay keys are set |
| Listings | No search, edit or close. Representatives could only approve | Indexed search, filters, sorting, pages; edit, close, reject with a reason |
| Jobs | Representatives could not see applicants on screen | Applicant list and status, with notifications |
| Finding out that something happened | You had to look | Live notifications |
| Overview | None | Sales, spending and verification statistics; market price for each crop |
