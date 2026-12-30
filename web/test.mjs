import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse } from "./build.mjs";
const source = readFileSync(
  new URL("../flow/主线章节.md", import.meta.url),
  "utf8",
);
test("章节完整，分支与无对白条目各自保留", () => {
  const { start, end, books } = parse(source.replaceAll("\n", "\r\n"));
  assert.equal(start.items.length, 3);
  assert.equal(end.items.length, 3);
  assert.equal(books.flatMap((b) => b.sources).length, 17);
  assert.deepEqual(
    books.filter((b) => b.sources.length > 1).map((b) => b.no),
    ["4", "5", "13"],
  );
  assert.deepEqual(
    books.filter((b) => !b.sources[0].quote).map((b) => b.no),
    ["6", "14"],
  );
  assert.notEqual(books[3].sources[0].where, books[3].sources[1].where);
});
test("不静默忽略缺失条目或引文", () => {
  assert.throws(() => parse(source.replace(/^\| 14 .+$/m, "")));
  assert.throws(() =>
    parse(source.replace("来源事件 531，", "来源事件 000，")),
  );
});
