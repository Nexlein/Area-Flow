// Prisma CLI configuration: where the schema and migrations live, and which database to migrate.
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Unset during `prisma generate`, which needs no database
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
