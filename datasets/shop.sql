-- Online shop dataset (article 3, usage scenario).
-- Some customers have no orders, so an INNER JOIN gives a different result than a LEFT JOIN.

CREATE TABLE customers (
  id          INT PRIMARY KEY,
  name        TEXT NOT NULL,
  email       TEXT NOT NULL UNIQUE,
  city        TEXT NOT NULL,
  created_at  DATE NOT NULL
);

CREATE TABLE orders (
  id           INT PRIMARY KEY,
  customer_id  INT NOT NULL REFERENCES customers(id),
  ordered_at   DATE NOT NULL,
  total_amount NUMERIC(10, 2) NOT NULL,
  status       TEXT NOT NULL CHECK (status IN ('new', 'paid', 'shipped', 'cancelled'))
);

INSERT INTO customers (id, name, email, city, created_at) VALUES
  (1, 'Olena Kovalenko',   'olena.k@example.com',   'Kyiv',            '2025-01-14'),
  (2, 'Andrii Melnyk',     'andrii.m@example.com',  'Lviv',            '2025-02-03'),
  (3, 'Iryna Shevchenko',  'iryna.s@example.com',   'Ivano-Frankivsk', '2025-02-20'),
  (4, 'Taras Bondarenko',  'taras.b@example.com',   'Odesa',           '2025-03-11'),
  (5, 'Mariia Tkachenko',  'mariia.t@example.com',  'Kharkiv',         '2025-04-02'),
  (6, 'Dmytro Kravchenko', 'dmytro.k@example.com',  'Kyiv',            '2025-05-19'),
  (7, 'Sofiia Oliinyk',    'sofiia.o@example.com',  'Lviv',            '2025-06-07'),
  (8, 'Yurii Lysenko',     'yurii.l@example.com',   'Dnipro',          '2025-07-23');

INSERT INTO orders (id, customer_id, ordered_at, total_amount, status) VALUES
  (101, 1, '2025-02-01',  450.00, 'shipped'),
  (102, 1, '2025-03-15', 1200.50, 'paid'),
  (103, 1, '2025-05-02',   89.99, 'cancelled'),
  (104, 2, '2025-02-10',  310.00, 'shipped'),
  (105, 3, '2025-03-01',   75.25, 'shipped'),
  (106, 3, '2025-04-18',  640.00, 'paid'),
  (107, 5, '2025-04-20', 2150.00, 'new'),
  (108, 6, '2025-06-01',  199.90, 'paid'),
  (109, 6, '2025-06-12',  520.00, 'shipped'),
  (110, 6, '2025-07-30',   45.00, 'new');
