# Changelog

## Unreleased

### Workbench refinement · 2026-12-01

- Corrected the first MRI styling pass: 12/18px conversation text, 32px shared header, 32px autosizing input, 8/10px page insets and compact project/asset rows. Combined scene actions and connection status into one viewport toolbar, and added computed-layout assertions.

- Unified navigation, catalogs, settings, status, dialogs and conversation chrome around the owner's MRI Data Agent design conventions, with compact spacing and consistent light/dark tokens.
- Added persistent grid/list asset views, project search/filter/sort, keyboard-accessible settings navigation and narrow-screen overflow checks.
- Split desktop transport into an on-demand chunk with explicit load-failure recovery; retained mounted Blender views across sidebar and page changes.
- Refreshed both README galleries with current captures, including a real Blender 4.3.2 desktop. See [scope and acceptance](docs/mri-workbench-upgrade.md).

## 0.1.0 — Initial release

### Creative workspace

- Refined sidebar typography, compact spacing, responsive message/composer layout and accessible resize controls.
- Codex-powered project conversations, reference attachments, Blender MCP tools, screenshots, snapshots and exports.
- Shared asset library, portable ZIP asset packages, templates, and installable skills.
- Neutral light and dark workbench with system status and execution history.

### Native deployment

- Reuse an installed Blender executable on the same host as the backend.
- Linux embedded desktops and local Blender windows; macOS native-window path detection.
- Native dependency setup, PostgreSQL connectivity checks, persistent local credentials and supervised service shutdown.
- Existing Docker deployment retained; no automatic replacement of host Blender.

### Fixes

- Scene restoration now propagates corruption/read failures and commits active bindings only after successful loading and metadata persistence.
- Studio closing reserves its lifecycle before saving, rejects reopening, coalesces duplicate close requests and allows retry after a save failure.
- Native configuration uses atomic private writes; explicit missing Blender paths no longer silently select another executable.
- Project forms retain pending state on Escape and support inline failure/retry.
- Project rename UI, persisted through the existing API and reflected across project tabs and lists.
- Synchronous create-submit guard and PostgreSQL-backed request receipts to prevent duplicate projects on retry.
- A failed Blender activation no longer leaves a successful project creation form ready to create another project.

### Project

- Extracted assistant shell, width controller, welcome screen, login, settings and shared view components; added sidebar persistence, pointer-cancellation and typography regressions.
- Project metadata service/routes/forms and asset contracts now have explicit module boundaries; MCP discovery definitions are separated from job execution.
- Added lifecycle fault-injection tests, source import-boundary checks and expanded browser regression coverage; see docs/code-quality-review.md.
- English and Simplified Chinese READMEs, MIT license, contribution/security guidance and explicit platform limitations.

This changelog records source changes, not proof that every deployment platform has passed acceptance. See [validation](docs/release-0.1.0.md).
