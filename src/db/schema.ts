// Drizzle schema entry point: every table is exported from here.
// drizzle-kit reads this file to generate migrations, and src/db/index.ts
// passes it to drizzle() for typed relational queries.
//
// Tables arrive together with Better Auth: its `user` table must exist first,
// because every business table references `user.id` with ON DELETE CASCADE.
export {};
