import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // A placeholder keeps client generation and image builds independent of production secrets.
    // Migration commands receive the real DATABASE_URL from the protected server env file.
    url: process.env.DATABASE_URL ?? "postgresql://build:build@127.0.0.1:5432/asakai_media?schema=public",
  },
});
