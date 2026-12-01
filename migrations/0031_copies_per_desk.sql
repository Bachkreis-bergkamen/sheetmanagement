-- How many players read from one printed copy of an instrument's part in the Stimmensatz (#251):
-- unset keeps the rule (two at a string desk, one elsewhere). Written from src/lib/server/db/schema.ts
-- like 0024; a test checks that the migrations give its tables.
-- Runs once, in one batch with its bookkeeping row: ADD COLUMN can't be repeated.

ALTER TABLE "instruments" ADD COLUMN "per_copy" TEXT;
