import { annotate } from "./evidence.mjs";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { strict as assert } from "node:assert";
const path = (name) => new URL(name, import.meta.url);
export function parse(text) {
  const sections = text.replaceAll("\r", "").split(/^## /m);
  function section(prefix) {
    const found = sections.find((s) => s.startsWith(prefix));
    assert(found, "缺少章节 " + prefix);
    const [title, ...lines] = found.split("\n");
    return {
      title,
      items: lines.filter((l) => l.startsWith("- ")).map((l) => l.slice(2)),
    };
  }
  const start = section("序章"),
    end = section("終章"),
    notes = section("限制");
  const chapters = section("十四本");
  const books = text
    .split("\n")
    .filter((l) => /^\|\s*\d+\s*\|/.test(l))
    .map((row, i) => {
      const cells = row
        .split("|")
        .slice(1, -1)
        .map((s) => s.trim());
      assert.equal(cells.length, 7, "书目列数异常");
      const [no, name, deposit, slot, events, location, remark] = cells;
      assert.equal(+no, i + 1);
      assert(name && slot && events && location, "书目字段缺失");
      assert.equal(+deposit, 1001 + i);
      const sources = events.split(/[,，、]\s*/).map((id) => {
        const quotes = chapters.items.filter((v) =>
          v.startsWith(name + "（来源事件 " + id + "，"),
        );
        assert.equal(
          quotes.length,
          1,
          name + " 来源事件 " + id + " 需对应一条引文记录",
        );
        const line = quotes[0],
          cut = line.indexOf("）：");
        assert(cut > 0);
        return {
          id,
          where: line.slice(line.indexOf("，") + 1, cut),
          quote: line.slice(cut + 2).trim(),
        };
      });
      return { no, name, deposit, slot, location, remark, sources };
    });
  assert.equal(books.length, 14);
  assert.equal(new Set(books.map((b) => b.name)).size, 14);
  assert(start.items.length && end.items.length && notes.items.length);
  return { start, end, notes, books };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = annotate(
    parse(readFileSync(path("../flow/主线章节.md"), "utf8")),
    readFileSync(path("../flow/events_readable.jsonl"), "utf8"),
    JSON.parse(readFileSync(path("../flow/scenes.json"), "utf8")),
  );
  const page = readFileSync(path("reader.html"), "utf8");
  mkdirSync(path("dist/"), { recursive: true });
  writeFileSync(
    path("dist/index.html"),
    page.replace('"__CHAPTER_DATA__"', () =>
      JSON.stringify(data).replaceAll("<", "\\u003c"),
    ),
  );
  console.log(
    "web/dist/index.html",
    data.books.length,
    "部",
    data.books.flatMap((b) => b.sources).length,
    "条来源",
  );
}
