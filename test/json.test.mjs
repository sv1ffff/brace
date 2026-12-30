import test from "node:test";
import assert from "node:assert/strict";
import { check, compare, countOf, format, indentOf, sizeOf, sortKeys } from "../src/json.ts";

const issue = (text) => {
  const result = check(text);
  assert.equal(result.ok, false, "expected a parse failure");
  return result.issue;
};

test("a valid document parses", () => {
  const result = check('{"a":1,"b":[true,null,"x"]}');
  assert.equal(result.ok, true);
  assert.deepEqual(result.value, { a: 1, b: [true, null, "x"] });
});

test("blank input is called out as empty", () => {
  assert.deepEqual(issue("   \n\t "), { message: "Empty input", line: 1, column: 1, position: 0 });
});

test("an error on a later line reports that line and column", () => {
  const found = issue('{\n  "a": 1,\n  "b": ,\n}');
  assert.equal(found.line, 3);
  assert.ok(found.column > 1);
});

test("a trailing comma reports where the comma is, not the start of the file", () => {
  const found = issue('[1, 2,]');
  assert.equal(found.line, 1);
  assert.equal(found.column, 7);
  assert.equal(found.position, 6);
});

test("an unquoted key reports its own position", () => {
  const found = issue('{"a": 1, b: 2}');
  assert.equal(found.line, 1);
  assert.equal(found.column, 10);
});

test("a document that ends early reports the end, not the start", () => {
  const found = issue('{"a": ');
  assert.equal(found.position, 6);
  assert.equal(found.column, 7);
});

test("a bad literal reports where the literal starts", () => {
  const found = issue('{"a": undefined}');
  assert.equal(found.position, 6);
});

test("an unterminated string reports the end of the input", () => {
  const found = issue('{"a": "b}');
  assert.equal(found.position, 9);
});

test("indent settings map to what JSON.stringify expects", () => {
  assert.equal(indentOf("2"), 2);
  assert.equal(indentOf("4"), 4);
  assert.equal(indentOf("tab"), "\t");
  assert.equal(indentOf("min"), 0);
});

test("format honours the indent setting", () => {
  assert.equal(format({ a: [1] }, "min"), '{"a":[1]}');
  assert.equal(format({ a: 1 }, "2"), '{\n  "a": 1\n}');
  assert.equal(format({ a: 1 }, "tab"), '{\n\t"a": 1\n}');
});

test("sortKeys sorts nested objects and keeps array order", () => {
  const sorted = sortKeys({ b: 1, a: { d: 2, c: 3 }, list: [{ z: 1, y: 2 }] });
  assert.deepEqual(Object.keys(sorted), ["a", "b", "list"]);
  assert.deepEqual(Object.keys(sorted.a), ["c", "d"]);
  assert.deepEqual(Object.keys(sorted.list[0]), ["y", "z"]);
});

test("compare names the path and the kind of every change", () => {
  const changes = compare({ a: 1, b: "x", c: [1, 2] }, { a: 2, b: "x", d: true, c: [1] });
  const byPath = Object.fromEntries(changes.map((change) => [change.path, change.kind]));
  assert.equal(byPath["$.a"], "changed");
  assert.equal(byPath["$.d"], "added");
  assert.equal(byPath["$.c[1]"], "removed");
  assert.equal(byPath["$.b"], undefined);
});

test("compare calls a change of type a type change, not a change of value", () => {
  const changes = compare({ a: "1" }, { a: 1 });
  assert.deepEqual(changes, [{ path: "$.a", kind: "type", before: "1", after: "1" }]);
});

test("compare keeps going through arrays of different lengths", () => {
  const changes = compare([1], [1, 2, 3]);
  assert.deepEqual(changes.map((change) => [change.path, change.kind]), [
    ["$[1]", "added"],
    ["$[2]", "added"],
  ]);
});

test("sizeOf counts bytes, not characters", () => {
  assert.equal(sizeOf("abc"), 5);
  assert.equal(sizeOf("مرحبا"), 12);
  assert.equal(sizeOf({ a: 1 }), 7);
});

test("countOf counts keys, arrays and leaf values", () => {
  assert.deepEqual(countOf({ a: 1, b: [1, 2], c: { d: null } }), { keys: 4, arrays: 1, values: 4 });
});
