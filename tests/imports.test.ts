import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { importAchievementsCsv } from "../src/lib/staff-achievements-import";

test("the achievement import explains a database error", async () => {
  mock.method(console, "error", () => {});
  // Any query on this client fails the way supabase-js reports it: a plain object, not an Error.
  const failing: unknown = new Proxy(() => failing, {
    get: (_target, key) =>
      key === "then"
        ? (done: (result: object) => void) =>
            done({ data: null, error: { message: "permission denied for table staff_profiles" } })
        : failing,
  });
  const row = { email: "a@b.in", type: "award", title: "T", year: "", description: "" };
  const summary = await importAchievementsCsv(failing as never, [row], {
    scope: { level: "global" } as never,
    departments: [],
  });
  mock.restoreAll();
  assert.equal(summary.created, 0);
  assert.match(summary.errors[0].message, /You do not have permission/);
});
