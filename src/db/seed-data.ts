import { readFileSync } from 'node:fs';

/** Seed content: one dataset, one topic and the JOIN task from the usage scenario of article 3. */

export const shopDataset = {
  name: 'shop',
  setup_sql: readFileSync(new URL('../../datasets/shop.sql', import.meta.url), 'utf8'),
  schema_description: [
    'customers(id, name, email, city, created_at)',
    'orders(id, customer_id → customers.id, ordered_at, total_amount, status)',
  ].join('\n'),
};

export const joinsTopic = {
  title: 'JOINs',
  position: 1,
  theory_md: [
    '# JOINs',
    '',
    'A join combines rows from two tables using a condition, usually a foreign key.',
    '',
    '- `INNER JOIN` keeps only the rows that have a match in both tables.',
    '- `LEFT JOIN` keeps every row of the left table; columns of the right table are',
    '  `NULL` where there is no match.',
    '',
    'Aggregates such as `COUNT(column)` ignore `NULL` values, while `COUNT(*)` counts rows.',
  ].join('\n'),
};

export const customerOrderCountTask = {
  title: 'Customers and their number of orders',
  position: 1,
  requires_order: false,
  description: [
    'The marketing department needs a list of all customers with the number of orders',
    'each of them has placed. Customers who have not placed an order yet must be included.',
    'The columns of the result are `customer_name` and `order_count`.',
  ].join(' '),
  reference_query: [
    'SELECT c.name AS customer_name, COUNT(o.id) AS order_count',
    'FROM customers c',
    'LEFT JOIN orders o ON o.customer_id = c.id',
    'GROUP BY c.id, c.name',
  ].join('\n'),
};
