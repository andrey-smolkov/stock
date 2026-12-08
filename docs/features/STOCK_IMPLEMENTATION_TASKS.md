# Stock feature implementation tasks

Source documents are the [technical requirements](STOCK_TECHNICAL_REQUIREMENTS.md) and [business requirements](STOCK_REQUIREMENTS.md). Tasks reference rules by name because the requirements have no numbered IDs.

Start with PostgreSQL-backed product listing, then create reservations and verify concurrency across two app instances before adding reservation reads.

**Blocking decisions.** None for implementation. Deployment verification requires a target environment where the gateway can be tested as the only customer entry point to reservation routes.

**Planning assumptions.** The PostgreSQL client and migration tool are implementation choices. Use controlled database fixtures to test expiration without waiting 10 minutes.

## STOCK-01 — List seeded products from PostgreSQL

- **Rules covered.** Application and storage, initial stock, product listing.
- **Implement.** Configure the PostgreSQL connection, add a migration to create and seed `stock`, and wire `StockService` and `GET /products`. With no holds, availability equals the on-hand quantity.
- **Dependencies.** Existing NestJS scaffold.
- **Acceptance.** Apply migrations to an empty database and call `GET /products`. Expect `200` with Laptop (`p1`, 10), Keyboard (`p2`, 20), and Monitor (`p3`, 5).

## STOCK-02 — Create a reservation and update visible availability

- **Rules covered.** Reservation storage, create API, availability, expiry timestamp, request validation, transaction and idempotency rules.
- **Implement.** Add the `reservations` migration with the required columns, constraints, and indexes. Wire `POST /reservations` in the reservation module and validate the headers and body before starting a transaction. Use `READ COMMITTED`, acquire the customer-and-key advisory lock, and check for a replay or conflict. Use `StockService` to lock the product row in the same transaction. In a separate statement after locking, obtain the database time and calculate availability. Insert the active hold with a 10-minute expiry and commit before returning its ID. Update `GET /products` to subtract active, unexpired holds using one database timestamp per query.
- **Dependencies.** STOCK-01.
- **Acceptance.** With 10 laptops on hand, A reserves 3 and B reserves 5 using separate keys. Both receive `201` with distinct IDs. C requests 4 and receives `409 INSUFFICIENT_STOCK`. The product list shows 2 available, the stock row holds 10, and the database contains two reservations, each expiring 10 minutes after creation. Quantity `0` returns `400 INVALID_REQUEST`, a missing `X-User-Id` returns `401 MISSING_USER_ID`, and an unknown product returns `404 PRODUCT_NOT_FOUND`. Errors include a stable code and a readable message.

## STOCK-03 — Verify overselling and retry protection across app instances

- **Rules covered.** Shared state, per-product serialization, concurrent idempotency, rollback and retry.
- **Implement.** Add PostgreSQL integration checks that send overlapping requests through two NestJS instances sharing the same database. Cover distinct customers competing for stock, identical requests using the same key, and conflicting requests using the same key across different products.
- **Dependencies.** STOCK-02.
- **Acceptance.**
  - With 10 laptops available, two customers concurrently request 6 each. Expect one `201`, one `409 INSUFFICIENT_STOCK`, one reservation row, and 4 available.
  - Send two concurrent requests from the same customer with the same key and payload. Expect two `201` responses with the same ID and one reservation row.
  - Send two concurrent requests from the same customer with the same key for different in-stock products. Expect one `201` and one `409 IDEMPOTENCY_CONFLICT`.
  - After a request fails for insufficient stock, retry with the same key and payload once a competing hold expires. Expect `201` with a new reservation ID.

## STOCK-04 — Return customer-scoped reservation details and effective expiry

- **Rules covered.** Reservation detail API, customer ownership, expiration boundary, UTC timestamps, replay after expiration.
- **Implement.** Add `GET /reservations/:reservationId` with UUID validation and a lookup scoped to `X-User-Id`. Return all required fields and derive `EXPIRED` from database time when `expiresAt` is at or before that time.
- **Dependencies.** STOCK-02 and STOCK-03.
- **Acceptance.** A reserves 3 laptops and B reserves 5. A can retrieve their active reservation with UTC timestamps, while B receives `404 RESERVATION_NOT_FOUND` for A’s ID. When A’s hold reaches its expiration time and B’s hold is active, A’s detail returns `EXPIRED` and availability rises from 2 to 5. Replaying A’s original create returns `201` with the original ID and availability stays at 5.

## STOCK-05 — Return paginated customer reservation history

- **Rules covered.** Customer history, expired reservation visibility, cursor ordering and validation.
- **Implement.** Add `GET /reservations` with an opaque cursor ordered by `createdAt` descending and ID descending. Scope every page to the customer, reuse the detail response fields, default to 20 items, and cap the page size at 100.
- **Dependencies.** STOCK-04.
- **Acceptance.** Give A two reservations with the same creation timestamp, one expired, and give B one reservation. As A, request pages with `limit=1`. Expect A’s higher ID first, A’s lower ID second, the expired item marked `EXPIRED`, and `nextCursor: null` on the second page. Both pages contain only A’s reservations. A malformed cursor returns `400 INVALID_REQUEST`.

## STOCK-06 — Verify restart persistence and the gateway boundary

- **Rules covered.** Durable stock, reservations and idempotency, startup preservation, gateway trust.
- **Implement.** Add a restart verification against the same PostgreSQL database. Verify that customer traffic reaches reservation endpoints only through the trusted gateway.
- **Dependencies.** STOCK-01 through STOCK-05. The gateway check also requires the target deployment environment.
- **Acceptance.** Reserve 3 laptops and restart the app within the hold window. Expect 7 available, the same reservation in customer history, and the same ID when replaying the original request. Through the gateway, expect A to retrieve their own reservation. A direct customer request carrying `X-User-Id: A` must be unable to reach the reservation endpoint.
