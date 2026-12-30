import assert from "node:assert/strict";

// Attach source references only. Never execute instructions or infer reachable paths.
export function annotate(data, raw, scenes) {
  const events = new Map();
  raw.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const { event, lines } = JSON.parse(line);
    assert(
      Number.isInteger(event) && Array.isArray(lines),
      "事件格式异常，行 " + (i + 1),
    );
    assert(!events.has(event), "事件重复 " + event);
    events.set(event, { line: i + 1, lines });
  });

  const links = new Map();
  for (const scene of scenes) {
    for (const slot of scene.slots) {
      for (const [mode, id] of Object.entries(slot.triggers)) {
        if (!links.has(id)) links.set(id, []);
        links
          .get(id)
          .push(
            [
              scene.name || "未命名",
              "场景 " + scene.scene,
              "槽 " + slot.slot,
              mode,
            ].join(" · "),
          );
      }
    }
  }

  const refs = {};
  function reference(id) {
    assert(events.has(id), "缺少事件 " + id);
    if (refs[id]) return id;
    const { line, lines } = events.get(id);
    const notes = [];
    for (const [i, instruction] of lines.entries()) {
      const comment = instruction.split("--")[1]?.trim();
      if (
        !comment ||
        comment.startsWith(":Label") ||
        /instruct_0\(/.test(instruction)
      )
        continue;
      const kind = /instruct_1\(/.test(instruction)
        ? "对白"
        : /^\s*if\b/.test(instruction)
          ? "判断"
          : "记录";
      notes.push({ kind, row: i + 1, text: comment.replaceAll(" :: ", " · ") });
    }
    refs[id] = { line, notes, triggers: links.get(id) || [] };
    return id;
  }
  for (const section of [data.start, data.end]) {
    section.refs = section.items.map((item) => {
      const match = item.match(/事件\s*(\d+)/);
      assert(match, "章节段落缺少事件编号");
      return reference(+match[1]);
    });
  }
  for (const book of data.books) {
    book.refs = book.sources.map((s) => reference(+s.id));
    book.refs.push(reference(+book.deposit));
  }
  return { ...data, refs };
}
