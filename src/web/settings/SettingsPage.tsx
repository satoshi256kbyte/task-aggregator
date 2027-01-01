// 設定の画面。4つの表をタブで切り替える。下書きはブラウザの中にだけ持ち、保存の時だけサーバーへ送る。
import type { Person } from "../../core/assignee";
import { useEffect, useRef, useState } from "preact/hooks";
import type { EnvPresenceResponse, SettingsResponse, ValidationIssue } from "../../core/messages";
import type { SettingsDraft } from "../../core/settings-messages";
import { httpSettingsApi } from "./api";
import type { SettingsApi } from "./api";
import { CredentialsTable } from "./CredentialsTable";
import { fromDraft, isDirty, toDraft } from "./draft";
import { IssueNote } from "./IssueNote";
import { lookupIssues } from "./issues";
import { AssigneeList } from "./AssigneeList";
import { MembersTable } from "./MembersTable";
import { MilestoneGroupsTable } from "./MilestoneGroupsTable";
import { ProjectsTable } from "./ProjectsTable";
import { backlogUrlTemplate } from "../../core/csv-import-handoff";
import { consumeCsvHandoff } from "../csv-import-store";
import { consumeHandoff, sessionStore } from "../name-matching-store";
import type { HandoffStore } from "../name-matching-store";

type Tab = "projects" | "credentials" | "members" | "milestoneGroups";

const TABS: { id: Tab; label: string }[] = [
  { id: "projects", label: "案件" },
  { id: "credentials", label: "トークンの割り当て" },
  { id: "members", label: "担当者の対応表" },
  { id: "milestoneGroups", label: "マイルストーンの組" },
];

export interface SettingsPageProps {
  api?: SettingsApi;
  /** 保存できたとき。ナビゲーションの案件の一覧を作り直すため */
  onSaved?: (settings: SettingsResponse) => void;
  /** 課題の画面から渡された名寄せの表記を読む先。渡さなければ同じタブの sessionStorage。null は使えないこと */
  nameMatchingStore?: HandoffStore | null;
  /** CSV の取り込みの画面から渡された「案件の追加へ」の一時データを読む先。渡さなければ同じタブの sessionStorage。null は使えないこと */
  csvImportStore?: HandoffStore | null;
  /** CSV の取り込みの、選択待ちの数。あれば、取り込みへ戻るリンクを出す */
  csvWaiting?: number;
}

type Loaded =
  | { state: "loading" }
  | { state: "error" }
  | { state: "ready"; revision: number; saved: SettingsDraft };

export function SettingsPage({
  api = httpSettingsApi,
  onSaved,
  nameMatchingStore = sessionStore(),
  csvImportStore = sessionStore(),
  csvWaiting = 0,
}: SettingsPageProps) {
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  const [draft, setDraft] = useState<SettingsDraft | null>(null);
  const [tab, setTab] = useState<Tab>("projects");
  const [banner, setBanner] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [presence, setPresence] = useState<EnvPresenceResponse | null>(null);
  const [people, setPeople] = useState<Person[] | null | undefined>(undefined);
  const [errors, setErrors] = useState<ValidationIssue[]>([]);
  /** 別の場所で変わった設定。保存していない変更があるときに、読み直すか残すかを選ばせる間だけ持つ */
  const [outside, setOutside] = useState<SettingsResponse | null>(null);

  const apply = (settings: SettingsResponse) => {
    const next = toDraft(settings);
    setLoaded({ state: "ready", revision: settings.revision, saved: next });
    setDraft(next);
    // 「ある」「ない」は、読み込んだあとと保存したあとに、保存済みの設定の名前で調べ直す
    void api.presence().then(setPresence);
    // 名寄せの一覧も、保存した対応表で作り直す
    void api.assignees().then((answer) => {
      setPeople(answer === null ? null : answer.people);
    });
  };

  /**
   * 課題の画面で選んだ表記を、読み込んだ設定の下書きに、名前が空の新しい行として足す(1回だけ)。
   * 保存はしない。保存は、名前を入れたあとの既存の保存だけが行う。表記はバナーに出さない
   */
  const receiveNameMatching = () => {
    const reading = consumeHandoff(nameMatchingStore);
    if (reading.kind === "none") return;
    if (reading.kind === "invalid") {
      setBanner("課題の画面から渡された名寄せの内容を読めませんでした。設定は変えていません");
      return;
    }
    const spellings = reading.handoff.spellings;
    if (reading.handoff.kind === "milestone") {
      setDraft((current) =>
        current === null
          ? current
          : {
              ...current,
              milestoneGroups: [...current.milestoneGroups, { name: "", milestones: spellings }],
            },
      );
      setTab("milestoneGroups");
      setBanner(
        `課題の画面で選んだ名前 ${String(spellings.length)}件を、マイルストーンの組の新しい行に入れました。題を入れて保存してください`,
      );
      return;
    }
    setDraft((current) =>
      current === null
        ? current
        : { ...current, members: [...current.members, { name: "", accounts: spellings }] },
    );
    setTab("members");
    setBanner(
      `課題の画面で選んだ表記 ${String(spellings.length)}件を、担当者の対応表の新しい行に入れました。名前を入れて保存してください`,
    );
  };

  /**
   * CSV の取り込みの画面で「案件の追加へ進む」を選んだとき、Backlog の URL のひな形を入れた、新しい案件の行を足す(1回だけ)。
   * 保存はしない。スペースのホスト名は、利用者が入れる。キーはバナーに出さない
   */
  const receiveCsvImport = () => {
    const reading = consumeCsvHandoff(csvImportStore);
    if (reading.kind === "none") return;
    if (reading.kind === "invalid") {
      setBanner("CSV の取り込みの画面から渡された内容を読めませんでした。設定は変えていません");
      return;
    }
    const url = backlogUrlTemplate(reading.handoff.key);
    setDraft((current) =>
      current === null
        ? current
        : {
            ...current,
            projects: [
              ...current.projects,
              { name: "", key: "", sources: [{ url, startField: "", dueField: "", csv: "" }] },
            ],
          },
    );
    setTab("projects");
    setBanner(
      "CSV の取り込みで選んだプロジェクトキーから、案件の新しい行を入れました。案件の名前と、URL のスペースのホスト名を入れて保存してください",
    );
  };

  useEffect(() => {
    let active = true;
    api.load().then(
      (settings) => {
        if (!active) return;
        apply(settings);
        receiveNameMatching();
        receiveCsvImport();
      },
      () => {
        if (active) setLoaded({ state: "error" });
      },
    );
    return () => {
      active = false;
    };
  }, [api]);

  const dirty = loaded.state === "ready" && draft !== null && isDirty(draft, loaded.saved);

  // 外で変わった設定を見つけたとき。保存していない変更がなければ読み直し、あれば選ばせる
  const noticeOutside = (latest: SettingsResponse, hasDraft: boolean) => {
    if (hasDraft) {
      setOutside(latest);
      setBanner("設定が外で変わりました");
    } else {
      apply(latest);
      setBanner("設定が外で変わったので、読み直しました");
    }
  };

  // イベントの中で、いまの版と下書きの有無を読むため
  const current = useRef({ revision: -1, dirty: false });
  current.current = { revision: loaded.state === "ready" ? loaded.revision : -1, dirty };

  // ページが見える状態に戻ったときだけ、版を比べる。定期の問い合わせはしない(docs/画面構成.md「設定の画面」)
  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== "visible" || current.current.revision < 0) return;
      api.load().then(
        (latest) => {
          if (latest.revision !== current.current.revision)
            noticeOutside(latest, current.current.dirty);
        },
        () => undefined,
      );
    };
    document.addEventListener("visibilitychange", check);
    return () => {
      document.removeEventListener("visibilitychange", check);
    };
  }, [api]);

  // 保存していない変更があるときだけ、離れる前のブラウザの確認を出す(閉じるのは止められない)
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
    };
  }, [dirty]);

  if (loaded.state === "loading" || draft === null) {
    return loaded.state === "error" ? (
      <p role="alert">設定を読めませんでした。</p>
    ) : (
      <p>読み込んでいます。</p>
    );
  }
  if (loaded.state === "error") return <p role="alert">設定を読めませんでした。</p>;

  const save = async () => {
    setSaving(true);
    setBanner("");
    setErrors([]);
    const outcome = await api.save(loaded.revision, fromDraft(draft));
    setSaving(false);
    if (outcome.kind === "saved") {
      apply(outcome.settings);
      setBanner("保存しました");
      onSaved?.(outcome.settings);
    } else if (outcome.kind === "invalid") {
      setErrors(outcome.errors);
      setBanner("保存できませんでした。項目の横の理由を見て、直してください");
    } else if (outcome.kind === "conflict") {
      try {
        noticeOutside(await api.load(), true);
      } catch {
        setBanner("設定が外で変わりました。読み直してください");
      }
    } else {
      setBanner("保存できませんでした");
    }
  };

  const issue = lookupIssues(errors);
  const tabsWithIssues = TABS.filter((t) => errors.some((e) => e.path.startsWith(t.id)));

  return (
    <section aria-labelledby="settings-title" class="settings">
      <h2 id="settings-title">設定</h2>
      <div class="settings-bar">
        <button type="button" id="save" disabled={saving} onClick={() => void save()}>
          保存
        </button>
        <span id="dirty">{dirty ? "保存していない変更があります" : ""}</span>
        <span id="banner" role="status">
          {banner}
        </span>
        <IssueNote issue={issue("")} />
        {csvWaiting > 0 && (
          <a href="/csv-import" class="csv-back">
            CSV の取り込みへ戻る
          </a>
        )}
      </div>
      {outside !== null && (
        <div id="outside-choice" role="alert">
          <p>設定が別の場所で変わりました。読み直すと、入れた内容は消えます。</p>
          <button
            type="button"
            id="reload-outside"
            onClick={() => {
              apply(outside);
              setOutside(null);
              setErrors([]);
              setBanner("読み直しました");
            }}
          >
            読み直す
          </button>
          <button
            type="button"
            id="keep-draft"
            onClick={() => {
              // 入れた内容を残し、次の保存で、外で変わった設定を上書きする
              setLoaded({ state: "ready", revision: outside.revision, saved: toDraft(outside) });
              setOutside(null);
              setBanner("入れた内容を残しました。保存すると、別の場所の変更を上書きします");
            }}
          >
            入れた内容を残す
          </button>
        </div>
      )}
      {tabsWithIssues.length > 0 && (
        <p id="issue-tabs">間違いのある表: {tabsWithIssues.map((t) => t.label).join("、")}</p>
      )}
      <div role="tablist" aria-label="設定の種類">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => {
              setTab(t.id);
            }}
            onKeyDown={(e) => {
              // 左右の矢印、Home、End で、タブを移る(WAI-ARIA のタブの決まり)
              const index = TABS.findIndex((x) => x.id === t.id);
              const to =
                e.key === "ArrowRight"
                  ? (index + 1) % TABS.length
                  : e.key === "ArrowLeft"
                    ? (index - 1 + TABS.length) % TABS.length
                    : e.key === "Home"
                      ? 0
                      : e.key === "End"
                        ? TABS.length - 1
                        : -1;
              const next = TABS[to];
              if (next === undefined) return;
              e.preventDefault();
              setTab(next.id);
              document.getElementById(`tab-${next.id}`)?.focus();
            }}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "projects" && (
          <ProjectsTable
            rows={draft.projects}
            issue={issue}
            onChange={(projects) => {
              setDraft({ ...draft, projects });
            }}
          />
        )}
        {tab === "credentials" && (
          <CredentialsTable
            rows={draft.credentials}
            issue={issue}
            savedKeys={[
              ...new Set(loaded.saved.projects.map((p) => p.key).filter((k) => k !== "")),
            ]}
            presence={presence}
            onChange={(credentials) => {
              setDraft({ ...draft, credentials });
            }}
          />
        )}
        {tab === "members" && (
          <>
            <MembersTable
              rows={draft.members}
              issue={issue}
              onChange={(members) => {
                setDraft({ ...draft, members });
              }}
            />
            <AssigneeList people={people} />
          </>
        )}
        {tab === "milestoneGroups" && (
          <MilestoneGroupsTable
            rows={draft.milestoneGroups}
            issue={issue}
            onChange={(milestoneGroups) => {
              setDraft({ ...draft, milestoneGroups });
            }}
          />
        )}
      </div>
    </section>
  );
}
