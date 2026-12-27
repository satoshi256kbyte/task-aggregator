import { act } from "preact/test-utils";

/** 開いたときはガントなので、一覧の行を読むテストは、一覧へ切り替えてから読む */
export async function showList(root: HTMLElement): Promise<void> {
  const list = [...root.querySelectorAll<HTMLButtonElement>(".view-modes button")].find(
    (b) => b.textContent === "一覧",
  );
  await act(() => {
    list?.click();
  });
}
