// MCP が使う、読む関数の口(specs/015-mcp-read/research.md R2)。
// src/server/app.ts が、画面と同じ関数(buildNav、buildBoard)で作って渡す。MCP は db と adapters を import しない。
import type { BoardState } from "../core/messages";
import type { Service } from "../core/types";

export interface McpProjectSource {
  /** 取得元のキー(list_tasks の source に渡す値) */
  key: string;
  service: Service;
  label: string;
}

export interface McpProject {
  name: string;
  /** 案件ごとのトークンを選ぶキー。なければ入れない */
  key?: string;
  sources: McpProjectSource[];
}

export interface McpReader {
  /** 設定の案件の一覧。取得元の URL と CSV の場所は入れない */
  projects(): McpProject[];
  /** 案件の全部の範囲の、画面と同じ state。知らない案件は null */
  board(project: string): BoardState | null;
}
