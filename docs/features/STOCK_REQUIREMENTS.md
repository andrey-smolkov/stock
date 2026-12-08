# Stock feature requirements

Customers can view available stock, temporarily reserve units of a product, and retrieve their own reservations. The system must prevent overselling across concurrent requests and service instances.

## Initial stock

| Product ID | Product | On-hand quantity |
|---|---|---:|
| p1 | Laptop | 10 |
| p2 | Keyboard | 20 |
| p3 | Monitor | 5 |

## Stock and availability

- The Stock Service owns the `stock` table, which records each product's on-hand quantity.
- The Reservation Service owns the `reservations` table, which records each customer's holds.
- Both tables live in a shared database. Stock and reservation records must survive restarts, and all service instances must use the same state.
- Customers can list all products with their current available quantity. Availability equals on-hand quantity minus the total quantity in active, unexpired reservations for that product.
- The availability check and reservation insert must be atomic across concurrent requests for the same product. Available quantity must never become negative.

## Create a reservation

- A create request specifies one product, a positive integer quantity, and an `Idempotency-Key`. The service uses the `userId` attached to the request by the API gateway.
- The service creates a reservation only when the requested quantity is available. A customer may hold multiple active reservations, including for the same product.
- Each reservation has a unique ID and stores the customer ID, product ID, quantity, creation time, and expiration time. Its initial status is `ACTIVE` and it expires 10 minutes after creation.
- A new reservation immediately reduces availability by the requested quantity. The stock table continues to record the same on-hand quantity.
- The idempotency key is scoped to the customer. Repeating a successful request with the same key and payload returns the original reservation without creating another hold. Reusing the key for a different payload after a successful request returns a conflict. An unsuccessful create attempt is evaluated again on retry.
- Invalid quantities, unknown products, insufficient stock, and idempotency conflicts return meaningful errors.

## Expiration and history

- At or after the stored expiration time, an active reservation is treated as `EXPIRED` and its quantity stops counting against availability. Stock becomes available through this calculation without an increment to on-hand quantity.
- Customers can retrieve their own reservations by ID and list their own reservation history. The service scopes both reads to the gateway-provided `userId`.
- Reservation details include the reservation ID, customer ID, product ID, quantity, current status, creation time, and expiration time. Expired reservations remain in the database and visible in history.

## Release scope

This release covers product availability, reservation creation, expiration, and customer reservation reads. Cancellation, modification, extension, confirmation, payment integration, and API gateway implementation are outside its scope.

## Acceptance scenarios

### Reserve and expire

1. Start with 10 laptops on hand and no reservations.
2. Customer A reserves 3 laptops. Availability falls to 7.
3. Customer B reserves 5 laptops. Availability falls to 2.
4. Customer C requests 4 laptops. The service rejects the request and availability stays at 2.
5. After Customer A's reservation expires and while Customer B's is still active, availability rises to 5. On-hand quantity stays at 10 throughout. Customer A can retrieve the expired reservation in their history.

### Concurrent requests and retries

- With 10 units available, two simultaneous requests for 6 units each result in one reservation and one insufficient-stock error. Availability is 4.
- Simultaneous retries of the same successful create request produce one reservation and one hold. Reusing that key for a different quantity returns a conflict.
- Customer B cannot retrieve Customer A's reservation by ID or see it in their history.
