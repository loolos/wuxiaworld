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

import { annotate } from "./evidence.mjs";
const events = readFileSync(
  new URL("../flow/events_readable.jsonl", import.meta.url),
  "utf8",
);
const scenes = JSON.parse(
  readFileSync(new URL("../flow/scenes.json", import.meta.url), "utf8"),
);
test("序章、书目与终章的引用可回查，初始入口独立展示", () => {
  const data = annotate(parse(source), events, scenes);
  assert.equal(Object.keys(data.refs).length, 35);
  assert.deepEqual(data.start.refs, [1, 54, 33]);
  assert.deepEqual(data.end.refs, [1015, 1016, 1017]);
  assert.deepEqual(data.books[3].refs, [528, 531, 1004]);
  assert.equal(data.refs[1].notes.filter((n) => n.kind === "对白").length, 7);
  assert.match(data.refs[1].triggers.join(""), /空格/);
  assert(data.refs[33].notes.some((n) => n.kind === "判断"));
  const lines = events.split("\n");
  for (const [id, entry] of Object.entries(data.refs)) {
    assert.equal(JSON.parse(lines[entry.line - 1]).event, +id);
  }
  assert.equal(data.refs[33].triggers.length, 0);
});
test("引用缺失和重复记录均阻止生成", () => {
  const first = events.split("\n")[0];
  assert.throws(() => annotate(parse(source), first, scenes), /缺少事件/);
  assert.throws(
    () => annotate(parse(source), first + "\n" + first, scenes),
    /事件重复/,
  );
});
