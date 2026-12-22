# Load tests

Run on one 4-core cloud machine with the API, MongoDB 7 and the test client all on it, so these numbers have no network delay in them. The free hosting plan is much smaller and will be slower.

## Chat

`npm run loadtest -- --clients 1000 --rate 200 --seconds 8 --history 500`

Real logged-in Socket.io connections, two people per chat. Latency runs from `sendMessage` on one socket to `receiveMessage` on the other person's, after the message is saved.

**1,000 connections, 200 messages a second.** Only the length of the existing chats changes.

| Messages already in each chat | p50 before | p50 after | p95 before | p95 after | Memory before | Memory after |
|---|---|---|---|---|---|---|
| 0 | 2.9 ms | 3.6 ms | 3.8 ms | 4.7 ms | 158 MB | 172 MB |
| 100 | 4.7 ms | 3.5 ms | 8.3 ms | 4.6 ms | 190 MB | 169 MB |
| 500 | 6,493 ms | 3.6 ms | 12,896 ms | 4.7 ms | 1,400 MB | 171 MB |

With 500 messages per chat the old server had delivered 710 of 1,599 messages when the test stopped waiting, 10 seconds after the last one was sent. The new one delivered all 1,599.

**Why.** Every chat kept its messages in one array inside the chat document, so sending one message loaded, checked and saved the whole history. Messages now have their own collection, and sending inserts one small document. On empty chats that costs 0.7 ms more, because there are two writes instead of one. Existing chats are copied over at start-up and the originals are left in place.

**Limits, with 50 messages per chat**

| Connections | Messages a second | Delivered | p50 | p95 | p99 | Server memory | Server CPU |
|---|---|---|---|---|---|---|---|
| 5,000 | 499 | 3,998 of 3,998 | 3.8 ms | 6.6 ms | 18.2 ms | 286 MB | 79% of a core |
| 2,000 | 999 | 7,999 of 7,999 | 213 ms | 629 ms | 660 ms | 331 MB | 110% of a core |

About 1,000 messages a second is where one Node process runs out of CPU and messages start to queue. Going further needs several processes with the Socket.io Redis adapter.

## Market page

`npm run loadtest:search`, 20,000 listings, through the real API including the login check. The original line is its database query and JSON only, so it is slightly flattered.

| | p50 | p95 | Response |
|---|---|---|---|
| Original: every verified listing at once | 909 ms | 1,087 ms | 9,166 KB |
| Now: first page | 14.9 ms | 19.8 ms | 6 KB |
| Now: search "tom" | 9.3 ms | 11.7 ms | 6 KB |
| Now: search "onion nashik", cheapest first | 12.1 ms | 16.8 ms | 6 KB |
| Same three without indexes | 37, 56, 58 ms | 41, 60, 63 ms | 6 KB |

The test also found a mistake in the first version of these indexes. The sort breaks ties by `_id` but the index did not end in `_id`, so MongoDB fetched and sorted all 18,181 matches for 12 results. The first page took 116 ms then. `tests/ads.test.js` now checks how many documents each sort order reads.
