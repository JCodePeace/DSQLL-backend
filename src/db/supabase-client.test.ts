import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import { startTestServer, type TestServer } from '../test-utils/http.ts';
import {
  assertSupabaseReady,
  createSupabaseClient,
  SupabaseUnavailableError,
} from './supabase-client.ts';

/**
 * A stub of the Supabase REST API (PostgREST). The real supabase-js client talks to it,
 * so the test covers how the client reports each kind of failure.
 */
describe('assertSupabaseReady', () => {
  let stub: TestServer;
  let reply: { status: number; body: unknown } = { status: 200, body: [] };

  before(async () => {
    const app = express();
    app.get('/rest/v1/topics', (_req, res) => {
      res.status(reply.status).json(reply.body);
    });
    stub = await startTestServer(app);
  });

  after(async () => {
    await stub.close();
  });

  const client = () => createSupabaseClient(stub.url, 'sb_secret_test');

  it('passes when the topics table answers', async () => {
    reply = { status: 200, body: [] };
    await assert.doesNotReject(assertSupabaseReady(client()));
  });

  it('says to apply the migrations when the table is missing', async () => {
    reply = {
      status: 404,
      body: { code: 'PGRST205', message: "Could not find the table 'public.topics' in the schema cache" },
    };
    await assert.rejects(assertSupabaseReady(client()), (error: unknown) => {
      assert.ok(error instanceof SupabaseUnavailableError);
      assert.match(error.message, /migrations/);
      return true;
    });
  });

  it('says to check the key on 401', async () => {
    reply = { status: 401, body: { message: 'Invalid API key' } };
    await assert.rejects(assertSupabaseReady(client()), /SUPABASE_SECRET_KEY/);
  });

  it('says to check the URL when Supabase cannot be reached', async () => {
    // Port 9 (discard) is closed on a normal machine, so the connection is refused.
    const unreachable = createSupabaseClient('http://127.0.0.1:9', 'sb_secret_test');
    await assert.rejects(assertSupabaseReady(unreachable, { retry: false }), /SUPABASE_URL/);
  });
});
