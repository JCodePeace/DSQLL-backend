// npm run db:seed (also run by `prisma migrate reset`).
// Inserts the shop dataset, the JOINs topic and the task from the usage scenario of
// article 3. Upserts by natural key, so running it again creates no duplicates.
import { readFileSync } from 'node:fs';
import { prisma } from './prisma.ts';

const dataset = {
  name: 'shop',
  setupSql: readFileSync(new URL('../../datasets/shop.sql', import.meta.url), 'utf8'),
  schemaDescription: [
    'customers(id, name, email, city, created_at)',
    'orders(id, customer_id → customers.id, ordered_at, total_amount, status)',
  ].join('\n'),
};

const topic = {
  title: 'JOINs',
  position: 1,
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
};

const task = {
  title: 'Customers and their number of orders',
  position: 1,
  requiresOrder: false,
  description: [
    'The marketing department needs a list of all customers with the number of orders',
    'each of them has placed. Customers who have not placed an order yet must be included.',
    'The columns of the result are `customer_name` and `order_count`.',
  ].join(' '),
};

const referenceQuery = [
  'SELECT c.name AS customer_name, COUNT(o.id) AS order_count',
  'FROM customers c',
  'LEFT JOIN orders o ON o.customer_id = c.id',
  'GROUP BY c.id, c.name',
].join('\n');

try {
  const result = await prisma.$transaction(async (tx) => {
    const savedDataset = await tx.dataset.upsert({
      where: { name: dataset.name },
      create: dataset,
      update: dataset,
    });
    const savedTopic = await tx.topic.upsert({
      where: { title: topic.title },
      create: topic,
      update: topic,
    });
    const taskData = { ...task, topicId: savedTopic.id, datasetId: savedDataset.id };
    const savedTask = await tx.task.upsert({
      where: { topicId_title: { topicId: savedTopic.id, title: task.title } },
      create: { ...taskData, reference: { create: { referenceQuery } } },
      update: {
        ...taskData,
        reference: { upsert: { create: { referenceQuery }, update: { referenceQuery } } },
      },
    });
    return { datasetId: savedDataset.id, topicId: savedTopic.id, taskId: savedTask.id };
  });
  console.log(`Seed done: dataset ${result.datasetId}, topic ${result.topicId}, task ${result.taskId}`);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
