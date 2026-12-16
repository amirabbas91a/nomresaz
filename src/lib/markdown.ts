// Minimal, safe Markdown subset shared by the React preview and the DOCX generator (no raw HTML is ever rendered).
export type Run = { text: string; bold?: boolean; italic?: boolean; code?: boolean; math?: boolean; uncertain?: boolean; added?: boolean };
export type Block =
  | { type: "h"; level: 1 | 2 | 3; id: string; runs: Run[] }
  | { type: "p"; runs: Run[] }
  | { type: "quote"; runs: Run[] }
  | { type: "code"; lang?: string; text: string }
  | { type: "math"; text: string }
  | { type: "ul"; items: Run[][] }
  | { type: "ol"; items: Run[][] }
  | { type: "table"; rows: Run[][][] };

export function parseInline(src: string): Run[] {
  const runs: Run[] = [];
  const re = /(`[^`\n]+`|\$[^$\n]+\$|\*\*[^*]+\*\*|\*[^*\n]+\*|\[؟[^\]]*\]|\[افزوده:[^\]]*\])/g;
  let last = 0;
  for (const m of src.matchAll(re)) {
    if (m.index! > last) runs.push({ text: src.slice(last, m.index) });
    const t = m[0];
    if (t.startsWith("`")) runs.push({ text: t.slice(1, -1), code: true });
    else if (t.startsWith("$") && t.endsWith("$") && t.length > 2) runs.push({ text: t.slice(1, -1).trim(), math: true });
    else if (t.startsWith("**")) runs.push({ text: t.slice(2, -2), bold: true });
    else if (t.startsWith("[؟")) runs.push({ text: t, uncertain: true });
    else if (t.startsWith("[افزوده:")) runs.push({ text: t.slice(8, -1).trim(), added: true });
    else runs.push({ text: t.slice(1, -1), italic: true });
    last = m.index! + t.length;
  }
  if (last < src.length) runs.push({ text: src.slice(last) });
  return runs;
}

export function parseMarkdown(text: string): Block[] {
  const lines = text.replace(/\r/g, "").split("\n");
  const blocks: Block[] = [];
  let para: string[] = [];
  let hIdx = 0;
  const flush = () => {
    if (para.length) blocks.push({ type: "p", runs: parseInline(para.join(" ")) });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const t = line.trim();
    if (!t) { flush(); continue; }
    if (t.startsWith("```")) {
      flush();
      const lang = t.slice(3).trim() || undefined;
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      blocks.push({ type: "code", lang, text: codeLines.join("\n") });
      continue;
    }
    if (t.startsWith("$$")) {
      flush();
      if (t.endsWith("$$") && t.length > 4) {
        blocks.push({ type: "math", text: t.slice(2, -2).trim() });
      } else {
        const mathLines: string[] = [];
        const firstRest = t.slice(2).trim();
        if (firstRest) mathLines.push(firstRest);
        i++;
        while (i < lines.length && !lines[i].trim().endsWith("$$")) {
          mathLines.push(lines[i]);
          i++;
        }
        if (i < lines.length) {
          const endRest = lines[i].trim().slice(0, -2).trim();
          if (endRest) mathLines.push(endRest);
        }
        blocks.push({ type: "math", text: mathLines.join("\n") });
      }
      continue;
    }
    const h = t.match(/^(#{1,3})\s+(.*)$/);
    if (h) {
      flush();
      blocks.push({ type: "h", level: h[1].length as 1 | 2 | 3, id: `sec-${hIdx++}`, runs: parseInline(h[2]) });
      continue;
    }
    if (/^>\s?/.test(t)) { flush(); blocks.push({ type: "quote", runs: parseInline(t.replace(/^>\s?/, "")) }); continue; }
    if (/^[-*•]\s+/.test(t)) {
      flush();
      const items: Run[][] = [parseInline(t.replace(/^[-*•]\s+/, ""))];
      while (i + 1 < lines.length && /^\s*[-*•]\s+/.test(lines[i + 1])) items.push(parseInline(lines[++i].trim().replace(/^[-*•]\s+/, "")));
      blocks.push({ type: "ul", items });
      continue;
    }
    if (/^\d+[.)]\s+/.test(t)) {
      flush();
      const items: Run[][] = [parseInline(t.replace(/^\d+[.)]\s+/, ""))];
      while (i + 1 < lines.length && /^\s*\d+[.)]\s+/.test(lines[i + 1])) items.push(parseInline(lines[++i].trim().replace(/^\d+[.)]\s+/, "")));
      blocks.push({ type: "ol", items });
      continue;
    }
    if (t.startsWith("|")) {
      flush();
      const rows: Run[][][] = [];
      let j = i;
      while (j < lines.length && lines[j].trim().startsWith("|")) {
        const cells = lines[j].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
        if (!cells.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(cells.map(parseInline));
        j++;
      }
      i = j - 1;
      if (rows.length) blocks.push({ type: "table", rows });
      continue;
    }
    para.push(t);
  }
  flush();
  return blocks;
}
