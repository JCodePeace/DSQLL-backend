import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import { z } from 'zod';
import { startTestServer, type TestServer } from '../test-utils/http.ts';
import { AppError } from '../utils/app-error.ts';
import { errorHandler } from './error-handler.ts';
import { validate } from './validate.ts';

describe('validate middleware', () => {
  let server: TestServer;

  before(async () => {
    const app = express();
    app.use(express.json());
    app.post(
      '/tasks/:id',
      validate({
        params: z.object({ id: z.coerce.number().int().positive() }),
        query: z.object({ verbose: z.enum(['yes', 'no']).default('no') }),
        body: z.object({ studentId: z.string().min(1) }),
      }),
      (req, res) => {
        res.json({ params: req.params, query: req.query, body: req.body });
      },
    );
    app.get('/boom', () => {
      throw new AppError(409, 'NO_SUBMISSION', 'Submit a query first');
    });
    app.get('/crash', () => {
      throw new Error('secret internal detail');
    });
    app.use(errorHandler);
    server = await startTestServer(app);
  });

  after(async () => {
    await server.close();
  });

  it('replaces params, query and body with parsed values', async () => {
    const response = await fetch(`${server.url}/tasks/7`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ studentId: 's1', extra: 'dropped' }),
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      params: { id: 7 },
      query: { verbose: 'no' },
      body: { studentId: 's1' },
    });
  });

  it('collects issues from every location in one 400 response', async () => {
    const response = await fetch(`${server.url}/tasks/abc?verbose=maybe`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(response.status, 400);
    const body = (await response.json()) as {
      error: { code: string; details: { location: string; path: string }[] };
    };
    assert.equal(body.error.code, 'VALIDATION');
    assert.deepEqual(
      body.error.details.map((issue) => `${issue.location}:${issue.path}`).toSorted(),
      ['body:studentId', 'params:id', 'query:verbose'],
    );
  });

  it('a request without a JSON body is validated as an empty object', async () => {
    const response = await fetch(`${server.url}/tasks/1`, { method: 'POST' });
    assert.equal(response.status, 400);
  });

  it('AppError keeps its status and code', async () => {
    const response = await fetch(`${server.url}/boom`);
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), {
      error: { code: 'NO_SUBMISSION', message: 'Submit a query first' },
    });
  });

  it('unknown errors become 500 without internal details', async (t) => {
    t.mock.method(console, 'error', () => {});
    const response = await fetch(`${server.url}/crash`);
    assert.equal(response.status, 500);
    const text = await response.text();
    assert.ok(!text.includes('secret internal detail'));
    assert.equal((JSON.parse(text) as { error: { code: string } }).error.code, 'INTERNAL');
  });
});
