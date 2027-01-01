# UI Contract: 担当者の名寄せ

## Board mode

The board exposes the following user-visible controls while name matching is active.

| Control | Contract |
| --- | --- |
| 名寄せ | Starts matching mode in the current Gantt or list view. It does not call an API |
| 担当者名 | A keyboard-operable toggle button for each displayed assignee choice. Its accessible name identifies the task context and displayed name |
| 名寄せを保存 | Disabled when no spelling is selected. Stores a validated handoff in the current tab and navigates to `/settings` without saving settings |
| 名寄せをやめる | Clears matching selections and pending handoff data, then returns to normal board mode |
| Selection status | Announces selected state and selected count without exposing values in a URL or log |

The Gantt and list must expose the same assignee selection semantics.
A choice carries the displayed name and all source spellings belonging to that name.

## Settings handoff

The settings screen consumes one `assignee` handoff after the existing settings response is loaded.

```text
NameMatchingHandoff = {
  version: 1,
  kind: "assignee",
  spellings: string[]
}
```

The screen appends one new member draft row with an empty `name` and the handoff `spellings`,
selects the `members` tab, and marks the draft dirty. The existing Save button remains the only
persistence action and sends the existing settings document through `PUT /api/settings`.

Unknown versions, unknown kinds, invalid JSON, non-string spellings, empty spellings, and values above
the existing settings limits are rejected without changing the loaded settings. The screen announces a generic
handoff failure without showing the received value. The handoff is removed after successful consumption.

## Out of scope

- No new HTTP endpoint or SQLite entity.
- No direct append to an existing member row.
- No milestone matching UI in this feature.
- No external-service request during matching or handoff.
