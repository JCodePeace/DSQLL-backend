import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApp } from './app.ts';
import { startTestServer, type TestServer } from './test-utils/http.ts';

describe('app', () => {
  let server: TestServer;

  before(async () => {
    server = await startTestServer(createApp());
  });

  after(async () => {
    await server.close();
  });

  it('GET /health returns ok', async () => {
    const response = await fetch(`${server.url}/health`);
    assert.equal(response.status, 200);
    const body = (await response.json()) as { status: string; uptimeSeconds: number };
    assert.equal(body.status, 'ok');
    assert.equal(typeof body.uptimeSeconds, 'number');
  });

  it('does not send the X-Powered-By header', async () => {
    const response = await fetch(`${server.url}/health`);
    assert.equal(response.headers.get('x-powered-by'), null);
  });

  it('unknown routes return 404 NOT_FOUND', async () => {
    const response = await fetch(`${server.url}/nope`);
    assert.equal(response.status, 404);
    assert.equal(((await response.json()) as { error: { code: string } }).error.code, 'NOT_FOUND');
  });

  it('malformed JSON returns 400 INVALID_JSON', async () => {
    const response = await fetch(`${server.url}/health`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"broken": ',
    });
    assert.equal(response.status, 400);
    assert.equal(((await response.json()) as { error: { code: string } }).error.code, 'INVALID_JSON');
  });

  it('bodies over the limit return 413 BODY_TOO_LARGE', async () => {
    const response = await fetch(`${server.url}/health`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: 'x'.repeat(70 * 1024) }),
    });
    assert.equal(response.status, 413);
    assert.equal(((await response.json()) as { error: { code: string } }).error.code, 'BODY_TOO_LARGE');
  });
});
