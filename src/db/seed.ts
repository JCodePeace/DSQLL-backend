// Used to populate the database with default data until there is a proper process.
import { readFileSync } from 'node:fs';
import { prisma } from './prisma.ts';

interface SeedTask {
  title: string;
  position: number;
  requiresOrder: boolean;
  description: string;
  referenceQuery: string;
}

interface SeedTopic {
  title: string;
  position: number;
  theoryMd: string;
  tasks: SeedTask[];
}

const dataset = {
  name: 'shop',
  setupSql: readFileSync(new URL('../../datasets/shop.sql', import.meta.url), 'utf8'),
  schemaDescription: [
    'customers(id, name, email, city, created_at)',
    'orders(id, customer_id → customers.id, ordered_at, total_amount, status)',
  ].join('\n'),
};

const selectWhere: SeedTopic = {
  title: 'SELECT and WHERE',
  position: 1,
  theoryMd: [
    '# SELECT and WHERE',
    '',
    'A query reads rows from a table. `SELECT` names the columns to return, `FROM` names the table:',
    '',
    '```sql',
    'SELECT name, email',
    'FROM customers;',
    '```',
    '',
    '- `SELECT *` returns every column.',
    '- `AS` renames a column in the result: `SELECT name AS customer_name`.',
    '',
    '`WHERE` keeps only the rows for which the condition is true:',
    '',
    '```sql',
    'SELECT name, city',
    'FROM customers',
    "WHERE city = 'Lviv';",
    '```',
    '',
    '- Comparison operators: `=`, `<>` (or `!=`), `<`, `<=`, `>`, `>=`.',
    "- Text and dates go in single quotes: `'Lviv'`, `'2025-03-01'`. Text comparison is case-sensitive.",
    '- `AND` needs both conditions to be true, `OR` needs at least one. Use parentheses when you mix them:',
    "  `WHERE (city = 'Kyiv' OR city = 'Lviv') AND created_at >= '2025-03-01'`.",
    "- `IN` checks a list of values: `WHERE status IN ('paid', 'shipped')`.",
    '- A missing value is `NULL`. Test it with `IS NULL` or `IS NOT NULL`; `= NULL` is never true.',
    '',
    'Without `ORDER BY` the row order of the result is not guaranteed.',
  ].join('\n'),
  tasks: [
    {
      title: 'Customers from Kyiv',
      position: 1,
      requiresOrder: false,
      description: [
        'The Kyiv office wants to invite its local customers to an event.',
        'List the name and email of every customer who lives in Kyiv.',
        'The columns of the result are `name` and `email`.',
      ].join(' '),
      referenceQuery: ['SELECT name, email', 'FROM customers', "WHERE city = 'Kyiv'"].join('\n'),
    },
    {
      title: 'Large paid orders',
      position: 2,
      requiresOrder: false,
      description: [
        'The finance department checks large payments by hand.',
        'List every order with the status `paid` and a total amount greater than 500.',
        'The columns of the result are `id` and `total_amount`.',
      ].join(' '),
      referenceQuery: [
        'SELECT id, total_amount',
        'FROM orders',
        "WHERE status = 'paid' AND total_amount > 500",
      ].join('\n'),
    },
  ],
};

const joins: SeedTopic = {
  title: 'JOINs',
  position: 2,
  theoryMd: [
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
  tasks: [
    {
      title: 'Customers and their number of orders',
      position: 1,
      requiresOrder: false,
      description: [
        'The marketing department needs a list of all customers with the number of orders',
        'each of them has placed. Customers who have not placed an order yet must be included.',
        'The columns of the result are `customer_name` and `order_count`.',
      ].join(' '),
      referenceQuery: [
        'SELECT c.name AS customer_name, COUNT(o.id) AS order_count',
        'FROM customers c',
        'LEFT JOIN orders o ON o.customer_id = c.id',
        'GROUP BY c.id, c.name',
      ].join('\n'),
    },
  ],
};

const topics = [selectWhere, joins];

try {
  const result = await prisma.$transaction(
    async (tx) => {
      const savedDataset = await tx.dataset.upsert({
        where: { name: dataset.name },
        create: dataset,
        update: dataset,
      });
      const taskIds: number[] = [];
      for (const { tasks, ...topic } of topics) {
        const savedTopic = await tx.topic.upsert({
          where: { title: topic.title },
          create: topic,
          update: topic,
        });
        for (const { referenceQuery, ...task } of tasks) {
          const taskData = { ...task, topicId: savedTopic.id, datasetId: savedDataset.id };
          const savedTask = await tx.task.upsert({
            where: { topicId_title: { topicId: savedTopic.id, title: task.title } },
            create: { ...taskData, reference: { create: { referenceQuery } } },
            update: {
              ...taskData,
              reference: { upsert: { create: { referenceQuery }, update: { referenceQuery } } },
            },
          });
          taskIds.push(savedTask.id);
        }
      }
      return { datasetId: savedDataset.id, taskIds };
    },
    // Several round trips to the remote database; the 5 s default can be too short.
    { timeout: 20_000 },
  );
  console.log(`Seed done: dataset ${result.datasetId}, tasks ${result.taskIds.join(', ')}`);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
