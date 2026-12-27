// 設定の画面とサーバーのやり取り(docs/画面構成.md「HTTP API」)。下書きはサーバーに渡さない。保存の時だけ送る。
import type {
  AssigneesResponse,
  ConflictResponse,
  EnvPresenceResponse,
  SettingsDocument,
  SettingsResponse,
  ValidationIssue,
} from "../../core/messages";

export type SaveOutcome =
  | { kind: "saved"; settings: SettingsResponse }
  | { kind: "conflict"; revision: number }
  | { kind: "invalid"; errors: ValidationIssue[] }
  | { kind: "failed" };

export interface SettingsApi {
  load: () => Promise<SettingsResponse>;
  save: (revision: number, settings: SettingsDocument) => Promise<SaveOutcome>;
  /** 保存済みの設定にある環境変数の名前ごとの「ある」「ない」。読めなければ null */
  presence: () => Promise<EnvPresenceResponse | null>;
  /** 担当者の名寄せの一覧(`GET /api/assignees`)。読めなければ null */
  assignees: () => Promise<AssigneesResponse | null>;
}

export const httpSettingsApi: SettingsApi = {
  async load() {
    const res = await fetch("/api/settings");
    if (!res.ok) throw new Error("settings");
    return (await res.json()) as SettingsResponse;
  },
  async save(revision, settings) {
    let res: Response;
    try {
      res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ revision, ...settings }),
      });
    } catch {
      return { kind: "failed" };
    }
    if (res.status === 200)
      return { kind: "saved", settings: (await res.json()) as SettingsResponse };
    if (res.status === 409)
      return { kind: "conflict", revision: ((await res.json()) as ConflictResponse).revision };
    if (res.status === 422) {
      return {
        kind: "invalid",
        errors: ((await res.json()) as { errors: ValidationIssue[] }).errors,
      };
    }
    return { kind: "failed" };
  },
  async assignees() {
    try {
      const res = await fetch("/api/assignees");
      return res.ok ? ((await res.json()) as AssigneesResponse) : null;
    } catch {
      return null;
    }
  },
  async presence() {
    try {
      const res = await fetch("/api/env-presence");
      return res.ok ? ((await res.json()) as EnvPresenceResponse) : null;
    } catch {
      return null;
    }
  },
};
