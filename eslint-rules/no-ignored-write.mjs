// Supabase reports a failed write in `error` and a refused one as 0 rows; it never throws. A write
// whose result is thrown away therefore looks like a success. Use mustChange(), saveRecord() or
// writeAuditLog(), or read `error`.
const WRITES = new Set(["insert", "update", "upsert", "delete"]);

/** Is this a `client.from(...)....update(...)` chain? */
function isWrite(node) {
  let write = false;
  let current = node;
  while (current) {
    if (current.type === "AwaitExpression") current = current.argument;
    else if (current.type === "CallExpression") {
      const callee = current.callee;
      if (callee.type !== "MemberExpression") return false;
      if (callee.property.name === "then" || callee.property.name === "catch") return false;
      if (WRITES.has(callee.property.name)) write = true;
      if (callee.property.name === "from") return write;
      current = callee.object;
    } else return false;
  }
  return false;
}

export default {
  meta: {
    type: "problem",
    docs: { description: "Reject Supabase writes whose result is ignored" },
    messages: {
      ignored:
        "The result of this write is ignored, so a failed or refused save looks like a success. Wrap it in mustChange() or read `error`.",
    },
    schema: [],
  },
  create: (context) => ({
    ExpressionStatement(node) {
      if (isWrite(node.expression)) context.report({ node, messageId: "ignored" });
    },
    VariableDeclarator(node) {
      if (node.id.type !== "ObjectPattern" || !node.init || !isWrite(node.init)) return;
      const readsError = node.id.properties.some(
        (p) => p.type === "RestElement" || p.key.name === "error",
      );
      if (!readsError) context.report({ node, messageId: "ignored" });
    },
  }),
};
