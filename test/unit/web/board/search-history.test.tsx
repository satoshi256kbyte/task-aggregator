// @vitest-environment jsdom
// 検索の履歴(docs/機能-課題の絞り込み.md「search-history/*」、docs/画面構成.md「検索ボックス」)。
import { describe, expect, it } from "vitest";
import { act } from "preact/test-utils";
import { parseHistory, serializeHistory } from "../../../../src/core/search-history";
import {
  box,
  click,
  entry,
  focusBox,
  keywords,
  leave,
  listTitles,
  memoryStorage,
  mount,
  options,
  pick,
  press,
  radios,
  removeButtons,
  type,
  unmount,
} from "./search-history-support";

describe("履歴を残す(search-history/record-used-keywords)", () => {
  it("検索ボックスから離れたとき、札と組み合わせ方を先頭へ残し、入れかけの文字は残さない", async () => {
    const storage = memoryStorage();
    const root = await mount(storage);
    await pick(root, "山田");
    await pick(root, "ui");
    await click(radios(root)[1]);
    await type(root, "途中の文字");
    await leave(root);
    expect(parseHistory(storage.raw())).toEqual([
      entry("all", { kind: "assignee", value: "山田" }, { kind: "tag", value: "ui" }),
    ]);
    expect(storage.raw()).not.toContain("途中の文字");
  });

  it("札がないときと、検索ボックスの中でフォーカスが動くときは残さない", async () => {
    const storage = memoryStorage();
    const root = await mount(storage);
    await leave(root);
    expect(storage.raw()).toBeNull();
    await pick(root, "山田");
    const button = removeButtons(root)[0];
    await act(() => {
      box(root)?.dispatchEvent(
        new FocusEvent("focusout", { bubbles: true, relatedTarget: button ?? null }),
      );
    });
    expect(storage.raw()).toBeNull();
  });

  it("ページを離れる(pagehide)ときにも残す。札がなければ書かない", async () => {
    const storage = memoryStorage();
    const root = await mount(storage);
    await act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(storage.raw()).toBeNull();
    await pick(root, "佐藤");
    await act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(parseHistory(storage.raw())).toEqual([
      entry("by-kind", { kind: "assignee", value: "佐藤" }),
    ]);
  });

  it("同じ条件は先頭へ移して1件にし、20件を超えたら古いものから消える", async () => {
    const older = Array.from({ length: 19 }, (_, i) =>
      entry("any", { kind: "tag", value: `old${String(i)}` }),
    );
    const storage = memoryStorage(
      serializeHistory([entry("by-kind", { kind: "assignee", value: "山田" }), ...older]),
    );
    const root = await mount(storage);
    await pick(root, "佐藤");
    await leave(root);
    let saved = parseHistory(storage.raw());
    expect(saved).toHaveLength(20);
    expect(saved[0]).toEqual(entry("by-kind", { kind: "assignee", value: "佐藤" }));
    expect(saved.at(-1)?.keywords[0]?.value).toBe("old17");
    await press(removeButtons(root)[0] ?? null, "Delete");
    await pick(root, "山田");
    await leave(root);
    saved = parseHistory(storage.raw());
    expect(saved.filter((e) => e.keywords[0]?.value === "山田")).toHaveLength(1);
    expect(saved[0]?.keywords[0]?.value).toBe("山田");
  });
});

describe("履歴から選ぶ(search-history/pick-from-history ほか)", () => {
  const stored = () =>
    memoryStorage(
      serializeHistory([
        entry("all", { kind: "assignee", value: "佐藤" }, { kind: "tag", value: "ui" }),
        entry("any", { kind: "milestone", value: "v1" }),
        entry("by-kind", { kind: "tag", value: "<b>太字</b>" }),
      ]),
    );

  it("空の入力欄にフォーカスすると、「履歴」の見出しの下に新しい順で出す。履歴がなければ見出しも出さない", async () => {
    const empty = await mount(memoryStorage());
    await focusBox(empty);
    expect(empty.querySelector(".search-candidates [role='group']")).toBeNull();
    expect(box(empty)?.getAttribute("aria-expanded")).toBe("false");
    await unmount(empty);
    const root = await mount(stored());
    expect(options(root)).toEqual([]);
    await focusBox(root);
    expect(options(root)).toEqual([
      "担当者: 佐藤、タグ: ui、すべて×",
      "マイルストーン: v1、どれか×",
      "タグ: <b>太字</b>、標準×",
      "履歴をすべて消す",
    ]);
    const group = root.querySelector(".search-candidates [role='group']");
    expect(group?.getAttribute("aria-label")).toBe("履歴");
    expect(group?.querySelector(".search-group-title")?.textContent).toBe("履歴");
    expect(root.querySelector("[role='listbox'] b")).toBeNull();
    expect(box(root)?.getAttribute("aria-expanded")).toBe("true");
  });

  it("Enter で選ぶと、いまの札をその条件に置き換えてすぐ絞り、選んだ行を先頭へ移し、一覧を閉じる", async () => {
    const storage = stored();
    const root = await mount(storage);
    await pick(root, "山田");
    await focusBox(root);
    await press(box(root), "ArrowDown");
    await press(box(root), "Enter");
    expect(keywords(root)).toEqual(["マイルストーン: v1"]);
    expect(listTitles(root)).toEqual(["題名 1"]);
    expect(parseHistory(storage.raw())[0]).toEqual(
      entry("any", { kind: "milestone", value: "v1" }),
    );
    expect(options(root)).toEqual([]);
  });

  it("押して選べ、2つ以上の札の履歴は組み合わせ方も戻す", async () => {
    const root = await mount(stored());
    await focusBox(root);
    await act(() => {
      root
        .querySelector<HTMLElement>("[role='option']")
        ?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    });
    expect(keywords(root)).toEqual(["担当者: 佐藤", "タグ: ui"]);
    expect(radios(root)[1]?.getAttribute("aria-checked")).toBe("true");
    expect(listTitles(root)).toEqual(["題名 2"]);
  });

  it("文字を入れると、候補の下に、札の値にその文字を含む履歴を出し、履歴の行も矢印キーで選べる", async () => {
    const root = await mount(stored());
    await focusBox(root);
    await type(root, "ui");
    expect(options(root)).toEqual([
      "タグ: ui",
      "担当者: 佐藤、タグ: ui、すべて×",
      "履歴をすべて消す",
    ]);
    expect(
      [...root.querySelectorAll(".search-candidates [role='group']")].map((g) =>
        g.getAttribute("aria-label"),
      ),
    ).toEqual(["候補", "履歴"]);
    await type(root, "V1");
    expect(options(root)).toEqual([
      "マイルストーン: v1",
      "マイルストーン: v1、どれか×",
      "履歴をすべて消す",
    ]);
    await press(box(root), "ArrowDown");
    await press(box(root), "Enter");
    expect(keywords(root)).toEqual(["マイルストーン: v1"]);
  });

  it("当てはまる課題がない履歴を選んでも、札は出て、履歴は消えない", async () => {
    const storage = memoryStorage(
      serializeHistory([entry("by-kind", { kind: "tag", value: "別の案件の札" })]),
    );
    const root = await mount(storage);
    await focusBox(root);
    await press(box(root), "Enter");
    expect(keywords(root)).toEqual(["タグ: 別の案件の札"]);
    expect(root.querySelector(".empty")?.textContent).toContain(
      "キーワードに当てはまる課題はありません",
    );
    expect(parseHistory(storage.raw())).toHaveLength(1);
  });

  it("Escape は、文字があれば文字を消し、なければ履歴を閉じる", async () => {
    const root = await mount(stored());
    await focusBox(root);
    await type(root, "ui");
    await press(box(root), "Escape");
    expect(box(root)?.value).toBe("");
    expect(options(root)).toHaveLength(4);
    await press(box(root), "Escape");
    expect(options(root)).toEqual([]);
  });
});

describe("履歴を消して元に戻す(search-history/delete-and-undo-history)", () => {
  const stored = () =>
    memoryStorage(
      serializeHistory(["a", "b", "c"].map((value) => entry("all", { kind: "tag", value }))),
    );
  const note = (root: HTMLElement) => root.querySelector(".search-history-note");
  const values = (storage: { raw: () => string | null }) =>
    parseHistory(storage.raw()).map((e) => e.keywords[0]?.value);

  it("Shift+Delete で選んでいる1件を確認なしで消し、通知から元の並びへ戻せる", async () => {
    const storage = stored();
    const root = await mount(storage);
    await focusBox(root);
    await press(box(root), "ArrowDown");
    await press(box(root), "Delete", { shiftKey: true });
    expect(values(storage)).toEqual(["a", "c"]);
    expect(note(root)?.textContent).toContain("履歴を1件消しました");
    await click(note(root)?.querySelector("button"));
    expect(values(storage)).toEqual(["a", "b", "c"]);
    expect(note(root)).toBeNull();
  });

  it("Shift なしの Delete と、履歴でない行の Shift+Delete は何も消さない", async () => {
    const storage = stored();
    const root = await mount(storage);
    await focusBox(root);
    await press(box(root), "Delete");
    await press(box(root), "ArrowUp");
    await press(box(root), "Delete", { shiftKey: true });
    expect(values(storage)).toEqual(["a", "b", "c"]);
  });

  it("行の「×」を押すと、その1件を消す", async () => {
    const storage = stored();
    const root = await mount(storage);
    await focusBox(root);
    const close = root.querySelectorAll<HTMLButtonElement>(".search-history-row button")[2];
    expect(close?.tabIndex).toBe(-1);
    expect(close?.getAttribute("aria-label")).toBe("履歴「タグ: c、すべて」を消す");
    await act(() => {
      close?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    });
    expect(values(storage)).toEqual(["a", "b"]);
  });

  it("「履歴をすべて消す」で全部消え、元に戻すと元の並びに戻る", async () => {
    const storage = stored();
    const root = await mount(storage);
    await focusBox(root);
    await press(box(root), "ArrowUp");
    await press(box(root), "Enter");
    expect(storage.raw()).toBeNull();
    expect(note(root)?.textContent).toContain("履歴をすべて(3件)消しました");
    expect(options(root)).toEqual([]);
    await click(note(root)?.querySelector("button"));
    expect(values(storage)).toEqual(["a", "b", "c"]);
  });

  it("通知が消えたあとは、元に戻せない", async () => {
    const root = await mount(stored());
    await focusBox(root);
    await press(box(root), "ArrowUp");
    await press(box(root), "Enter");
    expect(note(root)).not.toBeNull();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10_100));
    });
    expect(note(root)).toBeNull();
  }, 15_000);
});

describe("履歴を残せないとき(search-history/work-without-history)", () => {
  it("localStorage が使えなくても、絞り込み、組み合わせ方、キーでの外し方は動き、履歴の見出しは出ない", async () => {
    const root = await mount(null);
    await focusBox(root);
    expect(root.querySelector(".search-candidates [role='group']")).toBeNull();
    await pick(root, "山田");
    await pick(root, "ui");
    await click(radios(root)[1]);
    expect(listTitles(root)).toEqual(["題名 2"]);
    await leave(root);
    await press(removeButtons(root)[0] ?? null, "Delete");
    expect(keywords(root)).toEqual(["タグ: ui"]);
  });

  it("読めない行は使わず、読める行だけを使う。壊れた値は履歴なし", async () => {
    const storage = memoryStorage(
      JSON.stringify({
        version: 1,
        entries: [
          { match: "bad", keywords: [{ kind: "tag", value: "x" }] },
          { match: "any", keywords: [{ kind: "tag", value: "読める" }] },
        ],
      }),
    );
    const root = await mount(storage);
    await focusBox(root);
    expect(options(root)).toEqual(["タグ: 読める、どれか×", "履歴をすべて消す"]);
    await unmount(root);
    const broken = await mount(memoryStorage("壊れた{"));
    await focusBox(broken);
    expect(broken.querySelector(".search-candidates [role='group']")).toBeNull();
  });
});
