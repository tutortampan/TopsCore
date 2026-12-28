---
trigger: model_decision
description: Guardrails for TopsCore admin datagrids (colgroup with fixed layout, wrap !important, zero-dim inline popovers, 3-letter attendance day labels, and CSS partial editing).
---

# Admin Table & Matrix Guardrails

1. **Always Pair `table-layout: fixed` with Explicit `<colgroup>`**:
   Every table locked to `table-layout: fixed; width: 100%; overflow-x: hidden;` MUST define a `<colgroup>` giving `STUDENT NAME` / `FULL NAME` a protected floor (`>= 150px–230px`) and compact fixed widths for `STEP`/`BTC`/`NIS`/`M/F`/`DOB`/`AGE`/`REL`. Without `<colgroup>`, browsers divide space equally and clip names.

2. **Defeat Global `white-space: nowrap !important` When Wrapping**:
   When a cell must wrap inside `.datagrid-table`, apply an explicit class with `white-space: normal !important; overflow-wrap: break-word !important; line-height: 1.3 !important; padding: 6px 8px !important;`.

3. **Zero-Dimming Optimistic Popovers for Rapid Table Edits**:
   Rapid row-level pickers (e.g. student Nickname Picker `#admin-nick-picker-modal`) MUST use a lightweight anchored floating popover (`background: transparent;` outside, click-outside to dismiss) and optimistic DOM updates (update UI immediately, persist to Supabase in background, roll back + toast on error). Never use a full-screen dark overlay or block close on network `await`.

4. **Attendance Day Headers Stay 3-Letter (`MON`–`SUN`)**:
   Do NOT shorten Attendance day sub-headers to single letters (`M, T, W, T, F, S`). Keep `MON`, `TUE`, `WED`, `THU`, `FRI`, `SAT`, `SUN` and widen `ATTENDANCE RECAP` (`P/E/S/A: 34px`, `RATE: 56px`) when space is tight.

5. **Edit CSS Source Partials, Never Generated Bundles**:
   Always edit `css/admin/*.css` source partials (e.g., `css/admin/admin-theme.css`), never the consolidated `css/admin.css` or `*.min.css`. Run `npm.cmd run build:css` afterward.
