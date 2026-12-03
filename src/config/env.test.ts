import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EnvValidationError, parseEnv } from './env.ts';

const required = {
  SUPABASE_URL: 'https://abc.supabase.co',
  SUPABASE_SECRET_KEY: 'sb_secret_test',
};

describe('parseEnv', () => {
  it('applies defaults for optional values', () => {
    assert.deepEqual(parseEnv(required), {
      nodeEnv: 'development',
      isProduction: false,
      port: 3000,
      supabase: { url: 'https://abc.supabase.co', secretKey: 'sb_secret_test' },
    });
  });

  it('treats empty values as not set', () => {
    assert.equal(parseEnv({ ...required, PORT: '', NODE_ENV: '  ' }).port, 3000);
  });

  it('coerces and maps values', () => {
    const config = parseEnv({ ...required, PORT: '8080', NODE_ENV: 'production' });
    assert.equal(config.port, 8080);
    assert.equal(config.isProduction, true);
  });

  it('accepts a local http Supabase URL', () => {
    assert.equal(
      parseEnv({ ...required, SUPABASE_URL: 'http://127.0.0.1:54321' }).supabase.url,
      'http://127.0.0.1:54321',
    );
  });

  it('passes the optional publishable key through when set', () => {
    assert.equal(
      parseEnv({ ...required, SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x' }).supabase.publishableKey,
      'sb_publishable_x',
    );
  });

  it('requires the Supabase settings', () => {
    assert.throws(
      () => parseEnv({ SUPABASE_URL: 'not a url' }),
      (error: unknown) =>
        error instanceof EnvValidationError &&
        error.issues.some((issue) => issue.startsWith('SUPABASE_URL')) &&
        error.issues.some((issue) => issue.startsWith('SUPABASE_SECRET_KEY')),
    );
  });

  it('reports every invalid variable', () => {
    assert.throws(
      () => parseEnv({ ...required, PORT: 'abc', NODE_ENV: 'staging' }),
      (error: unknown) =>
        error instanceof EnvValidationError &&
        error.issues.length === 2 &&
        error.issues.some((issue) => issue.startsWith('PORT')) &&
        error.issues.some((issue) => issue.startsWith('NODE_ENV')),
    );
  });
});
