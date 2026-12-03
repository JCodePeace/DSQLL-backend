import { PrismaPg } from '@prisma/adapter-pg';
import { config } from '../config/index.ts';
import { PrismaClient } from '../generated/prisma/client.ts';

const adapter = new PrismaPg({
  connectionString: config.database.url,
  max: config.database.poolMax,
});

/** The application's database client (Supabase Postgres). */
export const prisma = new PrismaClient({ adapter });
