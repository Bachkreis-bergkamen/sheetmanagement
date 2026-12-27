-- A piece's subtitle, beside its title: "Aus der Neuen Welt" for "Sinfonie Nr. 9". Programmes and
-- everything else keep naming pieces by the title alone. Written from src/lib/server/db/schema.ts
-- like 0024; a test checks that the migrations give its tables.
-- Runs once, in one batch with its bookkeeping row: ADD COLUMN can't be repeated.

ALTER TABLE "pieces" ADD COLUMN "subtitle" TEXT;
