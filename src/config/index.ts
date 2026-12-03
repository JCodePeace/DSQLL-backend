import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { EnvValidationError, parseEnv, type Config } from './env.ts';

function loadConfig(): Config {
  // Variables already set in the shell win over the ones in .env.
  if (existsSync('.env')) {
    loadEnvFile('.env');
  }

  try {
    return parseEnv(process.env);
  } catch (error) {
    if (error instanceof EnvValidationError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
}

/** The only place in the app that reads process.env. */
export const config: Config = loadConfig();
