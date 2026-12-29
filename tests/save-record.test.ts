import assert from "node:assert/strict";
import { test } from "node:test";
import { EditConflictError, pickChanges } from "../src/lib/save-record";

const loaded = {
  title: "Annual Day",
  description: null,
  start_date: "2026-12-12T00:00:00+00:00",
  updated_at: "1",
  metadata: { a: 1, b: { c: 2 } },
};

test("only edited columns are sent", () => {
  const edited = { ...loaded, title: "Annual Day 2026", description: "", start_date: "2026-12-12" };
  assert.deepEqual(pickChanges(loaded, edited, loaded), { title: "Annual Day 2026" });
});

test("someone else's change to another column is kept", () => {
  const latest = { ...loaded, description: "Written by B" };
  assert.deepEqual(pickChanges(loaded, { title: "New", description: null }, latest), {
    title: "New",
  });
});

test("the same column changed by both is refused and named", () => {
  const latest = { ...loaded, title: "Changed by B" };
  assert.throws(
    () => pickChanges(loaded, { title: "Changed by A" }, latest),
    (err) => err instanceof EditConflictError && err.message.includes("the title"),
  );
});

test("both typing the same value is not a conflict", () => {
  const latest = { ...loaded, title: "Same" };
  assert.doesNotThrow(() => pickChanges(loaded, { title: "Same" }, latest));
});

test("metadata is merged key by key", () => {
  const latest = { ...loaded, metadata: { a: 1, b: { c: 3 }, d: 4 } };
  const edited = { metadata: { a: 2, b: { c: 2 } } };
  assert.deepEqual(pickChanges(loaded, edited, latest), {
    metadata: { a: 2, b: { c: 3 }, d: 4 },
  });
  assert.throws(() => pickChanges(loaded, { metadata: { a: 1, b: { c: 9 } } }, latest), /the b /);
});

test("clearing a field is a change", () => {
  const row = { subtitle: "Old" };
  assert.deepEqual(pickChanges(row, { subtitle: null }, row), { subtitle: null });
});
