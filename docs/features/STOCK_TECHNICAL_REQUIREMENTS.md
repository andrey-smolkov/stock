# Stock feature technical requirements

The [stock feature requirements](STOCK_REQUIREMENTS.md) define the business rules and release scope.

## Application and storage

Run `StockService` and `ReservationService` in separate modules within one NestJS application. Both use the same PostgreSQL database and participate in the same transaction when creating a reservation. Every app instance connects to that database.

| Table | Owner | Required columns and constraints |
|---|---|---|
| `stock` | `StockService` | `product_id` primary key, `name`, and integer `quantity` constrained to zero or greater |
| `reservations` | `ReservationService` | UUID `id` primary key, `user_id`, `product_id` foreign key to `stock`, positive integer `quantity`, `status`, `created_at`, `expires_at`, and `idempotency_key` |

- Enforce uniqueness on `(user_id, idempotency_key)`. Index reservations on `(product_id, status, expires_at)` for availability and `(user_id, created_at, id)` for history.
- Store timestamps as PostgreSQL `timestamptz` and serialize them as UTC ISO 8601 strings.
- Use a database migration to load the initial Laptop, Keyboard, and Monitor rows from the business requirements. Application startup must preserve stored stock quantities and reservation history.

## Availability and expiration

- For each product, subtract the sum of quantities in `ACTIVE` reservations whose `expires_at` is greater than the database time. A product without qualifying reservations has its full on-hand quantity available.
- Use a single database time per availability query. During creation, obtain the database time after acquiring the locks and use it for the availability check, creation time, and expiration time.
- On reservation reads, derive the effective status from the stored status and expiration timestamp. An active reservation is reported as `EXPIRED` when `expires_at` is at or before the database time. The timestamp determines availability and status even when no requests ran at the deadline.

## Reservation creation transaction

1. Validate the gateway identity, idempotency key, product ID, and positive integer quantity before opening the transaction. Reject quantities outside the range supported by the database column.
2. Begin a PostgreSQL `READ COMMITTED` transaction. Acquire a transaction-scoped advisory lock derived from the customer ID and idempotency key so concurrent requests using the same key are processed in sequence, including requests for different products.
3. Look up the reservation by customer ID and key. If the stored product and quantity match, return its ID. If either differs, return an idempotency conflict.
4. Lock the target stock row with `SELECT … FOR UPDATE`. After the lock is acquired, query availability in a separate statement within the same transaction so the query sees holds committed by the preceding lock holder.
5. If enough units are available, insert one active reservation with an expiration time 10 minutes after creation. Commit before returning its ID. The stock quantity stays the same.
6. Roll back failed attempts so the key stays available for retry. The unique constraint also protects against duplicate holds at the database level.

## HTTP API

The gateway attaches `userId` to reservation requests as the `X-User-Id` header. The service uses this header to scope all reservation operations and rejects reservation requests with a missing or blank value. Deploy the app so only the trusted gateway can send customer traffic to these routes.

| Method and path | Request | Successful response |
|---|---|---|
| `GET /products` | No body | `200` with an array of products containing `productId`, `name`, and `availableQuantity` |
| `POST /reservations` | `Idempotency-Key` header and a JSON object with `productId` and `quantity` | `201` with `{ "reservationId": "…" }`. An identical retry returns the same status and ID, including after expiration. |
| `GET /reservations/:reservationId` | Reservation ID in the path | `200` with `reservationId`, `userId`, `productId`, `quantity`, `status`, `createdAt`, and `expiresAt` |
| `GET /reservations` | Optional `cursor` and `limit` query parameters | `200` with `items` containing reservation details and `nextCursor`, which is null on the last page |

History is ordered by creation time descending, then ID descending. Use an opaque cursor for that ordering, default to 20 results, and cap the page size at 100. Scope the query to the requesting customer on every page.

| HTTP status | Error code | Condition |
|---|---|---|
| `400` | `INVALID_REQUEST` | Invalid body, quantity, ID format, pagination, or missing or blank idempotency key |
| `401` | `MISSING_USER_ID` | Missing or blank gateway user ID on a reservation request |
| `404` | `PRODUCT_NOT_FOUND` | Unknown product on a new reservation request |
| `404` | `RESERVATION_NOT_FOUND` | Reservation is absent or belongs to another customer |
| `409` | `INSUFFICIENT_STOCK` | Requested quantity exceeds current availability |
| `409` | `IDEMPOTENCY_CONFLICT` | A successful key is reused with a different product or quantity |

Return a stable error code and a human-readable message for each error.

## Verification

- Run the business acceptance scenarios against PostgreSQL with concurrent requests from separate app instances.
- Verify that simultaneous requests with the same customer and key return a single reservation ID, and that simultaneous requests with conflicting payloads produce one success and one conflict when both payloads would otherwise succeed.
- Verify that a retry of an expired reservation returns its original ID, the detail endpoint reports `EXPIRED`, and availability includes the released units.
- Verify that reservations, customer history, and successful idempotency keys survive an app restart.
