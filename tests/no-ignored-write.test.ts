import { test } from "node:test";
import { RuleTester } from "eslint";
import rule from "../eslint-rules/no-ignored-write.mjs";

RuleTester.it = test;
RuleTester.describe = (_name: string, run: () => void) => run();

new RuleTester({ languageOptions: { ecmaVersion: 2022, sourceType: "module" } }).run(
  "no-ignored-write",
  rule,
  {
    valid: [
      'const { error } = await db.from("posts").insert(row);',
      'await mustChange(db.from("posts").update(row).eq("id", id).select("id"));',
      'await db.from("posts").select("id");',
      "map.delete(key);",
      'const { data } = await db.from("posts").select("id");',
    ],
    invalid: [
      { code: 'await db.from("posts").insert(row);', errors: 1 },
      { code: 'await db.from("posts").update(row).eq("id", id);', errors: 1 },
      {
        code: 'const { data } = await db.from("posts").delete().eq("id", id).select();',
        errors: 1,
      },
    ],
  },
);
