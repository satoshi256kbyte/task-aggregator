// @vitest-environment jsdom
// 組み合わせ方と、キーで札を外す(docs/機能-課題の絞り込み.md、docs/画面構成.md「検索ボックス」)。
import { describe, expect, it } from "vitest";
import {
  box,
  click,
  keywords,
  listTitles,
  mount,
  pick,
  press,
  radios,
  removeButtons,
  status,
  type,
} from "./search-history-support";

describe("条件の組み合わせ方(filter-tasks/choose-match-mode)", () => {
  it("札が2つ以上のときだけ、名前つきの radiogroup を出し、標準を選んでいる", async () => {
    const root = await mount();
    expect(root.querySelector("[role='radiogroup']")).toBeNull();
    await pick(root, "山田");
    expect(root.querySelector("[role='radiogroup']")).toBeNull();
    await pick(root, "ui");
    const group = root.querySelector("[role='radiogroup']");
    expect(group?.getAttribute("aria-label")).toBe("条件の組み合わせ方");
    expect(radios(root).map((r) => r.textContent)).toEqual(["標準", "すべて(AND)", "どれか(OR)"]);
    expect(radios(root).map((r) => r.getAttribute("aria-checked"))).toEqual([
      "true",
      "false",
      "false",
    ]);
  });

  it("選ぶとすぐ絞り直し、選んだ組み合わせ方と件数を role=status で伝える", async () => {
    const root = await mount();
    await pick(root, "山田");
    await pick(root, "佐藤");
    expect(listTitles(root)).toEqual(["題名 1", "題名 2", "題名 3"]);
    await click(radios(root)[1]);
    expect(listTitles(root)).toEqual(["題名 2"]);
    expect(radios(root)[1]?.getAttribute("aria-checked")).toBe("true");
    expect(status(root)).toBe("組み合わせ方: すべて。1件");
    await click(radios(root)[2]);
    expect(listTitles(root)).toEqual(["題名 1", "題名 2", "題名 3"]);
    expect(status(root)).toBe("組み合わせ方: どれか。3件");
    await click(radios(root)[0]);
    expect(status(root)).toBe("組み合わせ方: 標準。3件");
  });

  it("矢印キーで選びを動かし、端で回り込む", async () => {
    const root = await mount();
    await pick(root, "山田");
    await pick(root, "佐藤");
    await press(radios(root)[0] ?? null, "ArrowRight");
    expect(radios(root)[1]?.getAttribute("aria-checked")).toBe("true");
    expect(radios(root)[1]?.tabIndex).toBe(0);
    expect(radios(root)[0]?.tabIndex).toBe(-1);
    await press(radios(root)[1] ?? null, "ArrowLeft");
    await press(radios(root)[0] ?? null, "ArrowLeft");
    expect(radios(root)[2]?.getAttribute("aria-checked")).toBe("true");
    await press(radios(root)[2] ?? null, "ArrowDown");
    expect(radios(root)[0]?.getAttribute("aria-checked")).toBe("true");
    await press(radios(root)[0] ?? null, "ArrowUp");
    expect(radios(root)[2]?.getAttribute("aria-checked")).toBe("true");
  });

  it("札がすべてなくなると標準に戻り、札を足しても標準から始まる", async () => {
    const root = await mount();
    await pick(root, "山田");
    await pick(root, "佐藤");
    await click(radios(root)[1]);
    for (const button of removeButtons(root).reverse()) await click(button);
    expect(keywords(root)).toEqual([]);
    await pick(root, "山田");
    await pick(root, "佐藤");
    expect(radios(root).map((r) => r.getAttribute("aria-checked"))).toEqual([
      "true",
      "false",
      "false",
    ]);
  });
});

describe("キーで札を外す(filter-tasks/remove-a-keyword-by-key、remove-last-keyword-with-backspace)", () => {
  async function three(root: HTMLElement) {
    await pick(root, "山田");
    await pick(root, "v1");
    await pick(root, "ui");
  }

  it("札のボタンで Delete か Backspace を押すと、その札だけが外れ、フォーカスは次の札へ移る", async () => {
    const root = await mount();
    await three(root);
    expect(keywords(root)).toEqual(["担当者: 山田", "マイルストーン: v1", "タグ: ui"]);
    const buttons = removeButtons(root);
    await press(buttons[0] ?? null, "Delete");
    expect(keywords(root)).toEqual(["マイルストーン: v1", "タグ: ui"]);
    expect(document.activeElement).toBe(removeButtons(root)[0]);
    expect(status(root)).toBe("担当者 山田 を外しました。残り2件");
    await press(removeButtons(root)[0] ?? null, "Backspace");
    expect(keywords(root)).toEqual(["タグ: ui"]);
    expect(document.activeElement).toBe(removeButtons(root)[0]);
  });

  it("最後の札を外すと前の札へ、札がなくなると入力欄へフォーカスが移る", async () => {
    const root = await mount();
    await three(root);
    await press(removeButtons(root)[2] ?? null, "Delete");
    expect(document.activeElement).toBe(removeButtons(root)[1]);
    await press(removeButtons(root)[1] ?? null, "Delete");
    await press(removeButtons(root)[0] ?? null, "Delete");
    expect(keywords(root)).toEqual([]);
    expect(document.activeElement).toBe(box(root));
    expect(status(root)).toBe("担当者 山田 を外しました。残り0件");
  });

  it("外した札のぶんだけ絞り込みが変わる", async () => {
    const root = await mount();
    await pick(root, "山田");
    await pick(root, "ui");
    expect(listTitles(root)).toEqual(["題名 2"]);
    await press(removeButtons(root)[1] ?? null, "Delete");
    expect(listTitles(root)).toEqual(["題名 1", "題名 2"]);
  });

  it("左右の矢印で札のボタンの間を動き、右の端か Escape で入力欄へ戻る", async () => {
    const root = await mount();
    await three(root);
    await press(removeButtons(root)[2] ?? null, "ArrowLeft");
    expect(document.activeElement).toBe(removeButtons(root)[1]);
    await press(removeButtons(root)[1] ?? null, "ArrowRight");
    expect(document.activeElement).toBe(removeButtons(root)[2]);
    await press(removeButtons(root)[2] ?? null, "ArrowRight");
    expect(document.activeElement).toBe(box(root));
    await press(removeButtons(root)[0] ?? null, "Escape");
    expect(document.activeElement).toBe(box(root));
    await press(removeButtons(root)[0] ?? null, "Enter");
    expect(keywords(root)).toHaveLength(3);
  });

  it("入力欄が空の左矢印で、最後の札のボタンへ移る。札がなければ何も起きない", async () => {
    const root = await mount();
    await press(box(root), "ArrowLeft");
    await three(root);
    await press(box(root), "ArrowLeft");
    expect(document.activeElement).toBe(removeButtons(root)[2]);
    box(root)?.focus();
    await type(root, "x");
    await press(box(root), "ArrowLeft");
    expect(document.activeElement).toBe(box(root));
  });

  it("空の入力欄の Backspace は最後の札を外し、フォーカスは入力欄のまま。札がなければ何も起きない", async () => {
    const root = await mount();
    await press(box(root), "Backspace");
    expect(status(root)).toBe("");
    await three(root);
    box(root)?.focus();
    await press(box(root), "Backspace");
    expect(keywords(root)).toEqual(["担当者: 山田", "マイルストーン: v1"]);
    expect(document.activeElement).toBe(box(root));
    expect(status(root)).toBe("タグ ui を外しました。残り2件");
  });

  it("文字が入っているときと、変換中の Backspace は、札を外さない", async () => {
    const root = await mount();
    await three(root);
    await type(root, "あ");
    await press(box(root), "Backspace");
    expect(keywords(root)).toHaveLength(3);
    await type(root, "");
    await press(box(root), "Backspace", { isComposing: true });
    expect(keywords(root)).toHaveLength(3);
  });

  it("「×」で外すこともでき、読み上げる。札には全文の title がある", async () => {
    const root = await mount();
    await pick(root, "山田");
    expect(root.querySelector(".keyword-text")?.getAttribute("title")).toBe("山田");
    await click(removeButtons(root)[0]);
    expect(keywords(root)).toEqual([]);
    expect(status(root)).toBe("担当者 山田 を外しました。残り0件");
    // 外す札からフォーカスを先に移し、検索ボックスの外へ出さない
    expect(document.activeElement).toBe(box(root));
  });
});
