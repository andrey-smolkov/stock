-- Up migration
CREATE TABLE stock (
    product_id text PRIMARY KEY,
    name text NOT NULL,
    quantity integer NOT NULL CHECK (quantity >= 0)
);

INSERT INTO stock (product_id, name, quantity)
VALUES
    ('p1', 'Laptop', 10),
    ('p2', 'Keyboard', 20),
    ('p3', 'Monitor', 5);

-- Down migration
DROP TABLE stock;
