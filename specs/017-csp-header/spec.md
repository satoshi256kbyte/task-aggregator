# Feature Specification: Web の CSP ヘッダー(csp-header)

**Feature Branch**: `feature/csp-header`

**Created**: 2026-12-27

**Status**: Draft

**Input**: GitHub Issue #97「Web のサーバーが、docs/セキュリティ.md の決まりどおりに CSP のヘッダーを出す」

この機能は、Web 画面の HTML 応答に Content-Security-Policy ヘッダーを付ける。
製品の記述は変えず、作り方は [docs/セキュリティ.md](../../docs/セキュリティ.md) と
[docs/品質.md](../../docs/品質.md) に従う。

E2E のテストの名前は、次のシナリオの id にそろえる。

| id | 内容 |
| --- | --- |
| `csp-header/board-views-have-no-violations` | 課題の3つの見せ方で CSP 違反を出さない |
| `csp-header/settings-have-no-violations` | 設定の画面で CSP 違反を出さない |

## Clarifications

### Session 2026-12-27

- Q1: 動的な位置指定に使う Preact の `style` 属性をどうするか? / 推奨: B。
  いまのまま、Preact のオブジェクトの `style` で入れる。
  Preact はオブジェクトの `style` を、HTML の属性の文字ではなく CSSOM(`element.style`)で入れる。
  CSP の `style-src-attr` が止めるのは、HTML の `style` 属性の文字と `setAttribute("style", ...)` で、CSSOM は止めない。
  → B(2026-12-27、採用)。`style-src-attr 'none'` をヘッダーに含め、ガントの書き方は変えない。
  初めは A(`data-*` 属性と CSS の typed `attr()`)にしたが、typed `attr()` は Chromium の新しい版でしか動かず、
  ほかのブラウザーで棒の位置がなくなるので、やめた
- Q2: Vite の生成物にインラインの script/style がある場合の扱いは? / 推奨: A。ビルド設定を直して同一オリジンの外部ファイルにする
  → A(2026-12-27、確認結果)。`vite build` の `dist/web/index.html` は外部 script と外部 stylesheet だけだったため、設定変更は不要
- Q3: CSP ヘッダーを付ける応答の範囲は? / 推奨: A。HTML 応答だけに付ける
  → A(2026-12-27、採用)。JSON API、MCP、healthz、静的アセットの挙動を変えず、HTML 応答にだけ付ける

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Web の HTML をブラウザーが安全に読み込める (Priority: P1)

ブラウザーが Web の画面を開くと、HTML の応答に、外部の script、style、画像、通信を許さない CSP ヘッダーが付く。
画面は、インラインコードを使わずに、課題のガント、一覧、バーンダウンと設定を表示できる。

**Why this priority**: CSP は、画面へ外から来た文字が HTML やスクリプトとして動く被害をブラウザー側で抑える最後の守りだから。

**Independent Test**: HTML 応答のヘッダーをユニットテストで確認し、Playwright で課題の3つの見せ方と
設定画面を開いて、CSP 違反がコンソールにないことを確認する。

**Acceptance Scenarios**:

1. **Given** Web サーバーが起動している, **When** `/` または画面内の経路を GET する,
   **Then** HTML 応答に次の CSP が付く: `default-src 'none'; script-src 'self'; style-src 'self';
   style-src-attr 'none'; img-src 'self'; connect-src 'self'`
2. **Given** 課題が表示できる状態, **When** ガント、一覧、バーンダウンを表示する, **Then** ブラウザーのコンソールに CSP 違反が出ない(`csp-header/board-views-have-no-violations`)
3. **Given** 設定画面を表示できる状態, **When** 設定画面を開いてタブを切り替える, **Then** ブラウザーのコンソールに CSP 違反が出ない(`csp-header/settings-have-no-violations`)
4. **Given** JSON API、MCP、healthz、静的アセットへの応答, **When** 要求する, **Then** 既存の Content-Type とキャッシュ、JSON の応答を変えない

### Edge Cases

- Vite の `index.html` に script または style のインライン要素が増えた場合、E2E の CSP 違反として検出する。
- 文字の `style` 属性(`setAttribute("style", ...)` や HTML の中の `style="..."`)は、`style-src-attr 'none'` により違反になる。
  E2E で、違反として見つかることを確かめる。
- HTML ファイルがない場合は既存どおり JSON の 404 を返し、CSP の対象にしない。
- `/assets/*` の JavaScript、CSS、SVG は既存どおり静的アセットとして返す。

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Web サーバーは、Content-Type が HTML のすべての応答に、`default-src 'none'`、
  `script-src 'self'`、`style-src 'self'`、`style-src-attr 'none'`、`img-src 'self'`、
  `connect-src 'self'` を含む Content-Security-Policy ヘッダーを付けなければならない(MUST)。
- **FR-002**: Web の HTML と Vite のビルド成果物は、インラインの script と style を使ってはならない(MUST NOT)。
- **FR-003**: ガントチャートの動的な棒、遅れ表示、今日の線は、CSP の下でも、いまと同じ位置に出なければならない(MUST)。
  位置は、文字の `style` 属性ではなく、CSSOM で入れる。
- **FR-004**: JSON API、MCP、healthz、静的アセットへの応答の既存の Content-Type、キャッシュ、本文をこの機能だけの理由で変えてはならない(MUST NOT)。
- **FR-005**: ユニットテストは HTML 応答の CSP の値を検証しなければならない(MUST)。
- **FR-006**: Web E2E は、課題のガント、一覧、バーンダウンと設定の画面を操作し、CSP 違反をコンソールに記録しないことを検証しなければならない(MUST)。

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: HTML 応答の CSP ヘッダーが、指定した6つのディレクティブと `style-src-attr 'none'` を正確に含む。
- **SC-002**: 課題の3つの見せ方と設定画面の E2E で、CSP 違反のコンソールメッセージが0件になる。
- **SC-003**: CSP の下の E2E で、ガントの棒の幅が 0 にならず、既存の位置と幅のユニットテストが通る。
- **SC-004**: API、MCP、healthz、静的アセットの既存テストが通る。

## Assumptions

- `style-src-attr 'none'` は、docs の「インラインは許可しない」を明示する CSP 3 のディレクティブとして採用する。
- CSSOM で入れたスタイルは、CSP 3 の `style-src-attr` の対象外である。Playwright(Chromium)で、違反が出ないことと、
  文字の `style` 属性が止められることを確かめる。
- CSP ヘッダーの値は、HTML 応答へだけ付ける。API、MCP、healthz、アセットには付けない。
