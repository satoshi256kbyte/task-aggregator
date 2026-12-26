import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import { linkList, markdownLink } from "../../src/core/task-links";
import type { LinkSource } from "../../src/core/task-links";

/** Markdown のリンクの1行を読み、逃がした文字を戻す。読めなければ null */
function parse(line: string): { title: string; url: string } | null {
  const match = /^\[((?:\\[\\[\]]|[^\\[\]])*)\]\((<[^<>]*>|[^()\s]*)\)$/.exec(line);
  if (match === null) return null;
  const title = (match[1] ?? "").replace(/\\([\\[\]])/g, "$1");
  const raw = match[2] ?? "";
  return { title, url: raw.startsWith("<") ? raw.slice(1, -1) : raw };
}

const urlArb = fc
  .webUrl({ withQueryParameters: true, withFragments: true })
  .filter((u) => u.startsWith("https://"));

test.prop([fc.string(), urlArb])(
  "どんな題名でも、1行の Markdown のリンクとして読め、題名は改行を空白にした元の文字に戻る",
  (title, url) => {
    const line = markdownLink(title, url);
    expect(line.includes("\n")).toBe(false);
    expect(parse(line)).toEqual({ title: title.replace(/\r\n|\r|\n/g, " "), url });
  },
);

test.prop([
  fc.array(fc.record({ title: fc.string(), openUrl: fc.option(urlArb, { nil: undefined }) })),
])("まとめた行の数と飛ばした数の和は、渡した数で、並びは渡した順", (tasks) => {
  const input: LinkSource[] = tasks.map((t) =>
    t.openUrl === undefined ? { title: t.title } : { title: t.title, openUrl: t.openUrl },
  );
  const result = linkList(input);
  expect(result.copied + result.skipped).toBe(input.length);
  const lines = result.text === "" ? [] : result.text.split("\n");
  expect(lines).toHaveLength(result.copied);
  const urls = input.flatMap((t) => (t.openUrl === undefined ? [] : [t.openUrl]));
  expect(lines.map((line) => parse(line.slice(2))?.url)).toEqual(urls);
});
