# Workbench upgrade · 2026-12-01

This revision applies the owner's MRI Data Agent workbench conventions across Blender Pilot: compact navigation, a clear page hierarchy, small control radii, fine dividers, restrained cyan accents, and consistent light/dark surfaces. The central native Blender view and collapsible conversation sidebar remain the primary product experience.

## Reference inspected

The reference was the actual `shiluyuan/mri-data-agent` source at `042a38762c0c6357b369c0dcb2852fc16dc9b0a0`, including `web/styles/tokens.css`, `web/styles/base.css`, `web/styles/workbench.css`, the chat stylesheet, `PageHeader.tsx`, `Workbench.tsx` and `DataCenter.tsx`. Blender Pilot implements its own domain-specific components. No MRI imaging logic, backend, private data or dependencies are copied into this repository.

## What changed

- **Workspace shell:** a 164px expanded navigation rail, grouped destinations, 40px top bar, 30px project tabs and one 28px viewport toolbar containing scene actions. Navigation exposes the current page to assistive technology. The smaller rail gives the Blender canvas more room without changing how its instances remain mounted.
- **Shared design roles:** `design/tokens.css` owns both themes; `design/workbench.css` coordinates density across navigation, catalogs, forms, dialogs, templates, skills, recovery, system status and chat. Metadata is 10–11px; assistant output and message input follow the MRI reference at 12px with an 18px line height. Pointer-coarse layouts retain larger controls.
- **Projects:** search by name, filter to open projects, sort by name or update time, clear an empty result, rename and open. Status becomes unknown when health data is stale. `ProjectsPanel.tsx` is extracted from the application coordinator.
- **Reusable library:** grid and compact list views share the same items and actions. Selection survives view changes; the chosen view persists across navigation and reload. Search results remain visible while refreshing, with `aria-busy` and an updating indicator. Import, reference, favorite, edit and multi-selection retain the existing API behavior.
- **Settings:** the previous decorative section labels are now real navigation buttons. Selecting a section scrolls it into view, moves keyboard focus and announces the active location. Narrow layouts stack the form instead of overflowing horizontally.
- **Conversation:** the established per-turn reply, execution disclosure and single result card are retained and restyled consistently. Draft ownership, attachment uploads, retry confirmation, cancellation, reconnect and scroll intent remain covered by the existing suite.
- **Desktop transport:** noVNC is a separate ~187KB chunk, loaded when the remote viewport is created. The entry script is ~648KB instead of ~834KB before this split (about 22% smaller, uncompressed). The total remote-workspace download still includes both chunks. A failed chunk displays an explicit reload action while leaving chat available. Late imports cannot attach to disposed projects or overwrite the current read-only state.

No server API changes, new dependencies or database migrations are required. Existing saved projects, assets and conversations remain compatible. Existing theme preferences are preserved.

## Density correction after visual review

The first revision matched colors but retained larger text, extra headers and inherited spacing. The corrected layout follows the inspected MRI values for body typography, control sizing, page insets and composer behavior. This is an implementation of those conventions in Blender Pilot, not a pixel-identical copy of the MRI application.

| Surface | First revision | Corrected desktop layout |
| --- | --- | --- |
| Assistant body / line height | 14 / 21px | 12 / 18px |
| Assistant header | 44px, two lines | 32px, session and title on one line |
| Short-message input minimum | 54px | 32px, grows to 160px |
| Turn top padding / user-message gap | 10 / 9px | 4 / 4px |
| Page insets, vertical / horizontal | 16 / 18px | 8 / 10px |
| Project rows | at least 60px | at most 48px in the acceptance fixture |
| Library list rows | approximately 72px | at most 50px; metadata shares the title row |
| Settings input height | inherited padding produced larger controls | 26px |
| Expanded navigation | 184px | 164px |
| New-user assistant width | 400px | 380px; existing saved widths are preserved |
| Scene controls | separate file toolbar and connection strip | one 28px viewport toolbar |

The input's JavaScript autosizing now uses the same minimum as CSS. The density suite reads computed browser dimensions, checks that title and session really share a row, and verifies that the duplicate scene toolbar is absent. Small screens keep wrapping and touch targets; lower density does not require hiding the send, cancel, attachment, save or export actions.

## Acceptance

The local checks include TypeScript, production build, 132 Node tests and 16 Python deployment tests. Browser suites passed **24 conversation, 22 interface and 18 skill checks**, with no uncaught browser errors. Browser coverage includes conversation, project ownership and switching, system state, library views, project filters, keyboard navigation, settings focus, small-screen internal overflow, and desktop-chunk failure/recovery. Tests check both themes and 1440/1280/1024/768/375px layouts where applicable.

A fresh native run uses real **Blender 4.3.2**, mcp-for-blender 2.2.2 and native Codex app-server. It exercises object mutation, automatic screenshots, asset reuse, packed textures, snapshots, exports, skills, thread resume, interruption, VNC and sidebar continuity. Model responses are deterministic protocol fixtures; this is not a new live-provider inference acceptance. The database is the explicit PostgreSQL WASM-over-TCP test engine; Docker and a native PostgreSQL service were not rerun for this frontend revision.

Reports: [conversation](validation/mri-chat.json), [interface](validation/mri-interface.json), [skills](validation/mri-skills.json), [native Blender](validation/mri-native.json). README images are actual browser captures of the same application revision, converted losslessly; animation completion is enforced during capture. The existing >500KB entry-bundle advisory remains visible in build output.

## Reproduce

```bash
npm ci
npm run check
npx playwright install chromium
npm run verify:chat
npm run verify:interface
npm run verify:skills
# Requires Blender, MCP, desktop dependencies and their environment settings:
PILOT_TEST_DATA=.data/fresh-native-run npm run verify:blender
```

On a restricted test host without a native PostgreSQL service, explicitly set `PILOT_TEST_POSTGRES_MODE=wasm-wire`; this is a test mode, not the production database deployment recommendation. Screenshot manifests identify the tested application commit and source reports.
