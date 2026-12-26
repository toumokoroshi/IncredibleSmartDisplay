# AGENTS.md

## Project Rules

Before making implementation changes, read:

- documents/ImplementationPlan.md
- documents/ImplementationPlan_Addendum.md
- documents/ProjectCodingRules.md

Follow the coding rules in documents/ProjectCodingRules.md.

When an implementation decision changes future work, update the relevant documentation in the same change.

Each document owns one kind of information:

- `AGENTS.md`: rules for any contributor or AI tool.
- `documents/ImplementationPlan.md`: the current design and policy. It must always describe the current state.
- `documents/ImplementationPlan_Addendum.md`: the decision log (why and when). Sections whose decision is no longer current carry a `Status (YYYY-MM-DD): Superseded` or `Retired` line at the top.
- `README.md`: operator procedures only (how to build, run, and configure devices). It must not define policy.

A contradiction between documents is a documentation bug, not a precedence question. If you find one, do not pick a side silently: ask the user which is correct, then fix every affected document in the same change.

## Delivery And Privacy

The kiosk tablet (Fully Kiosk Browser) is served by the LAN-only local server (`server/local-server.mjs`, see documents/ImplementationPlan_Addendum.md §17 and §19). GitHub Pages remains only as a public demo build and is scheduled for retirement (Addendum §19). Do not add features that only work on GitHub Pages.

Treat all frontend code, config, bundled environment variables, public JSON, and public assets as publicly readable. This still holds on the LAN server: the repository and the Pages demo are public, and the LAN server has no authentication. LAN-only delivery does not by itself make private data acceptable.

Do not add API keys, OAuth tokens, refresh tokens, private iCal URLs, tokenized URLs, webhook URLs, private calendar IDs, home automation tokens, or personal calendar event details to frontend code, config, tests, generated JSON, logs, or screenshots.

Every provider must be explicit. Do not implicitly mix mock and real data.

Current normal data-source policy:

- Weather: `openMeteo`
- Calendar: `localDate`
- News: `staticJson`
- Traffic: `staticJson`
- PetPhoto: `staticManifest`
- Stocks: registered but disabled; `mock` is its only provider until a real source exists. Other widgets have no `mock` provider; mock data lives in `src/test/mocks` as test fixtures.

Private Google Calendar access is out of scope unless the documentation is updated with an accepted access-control model. The Cloudflare Access / home IP allowlist model (Addendum §13) is superseded; the home server (an Ubuntu NUC on the LAN, Addendum §24) is now in place, and private calendar may be re-evaluated against a LAN-only model hosted there. Do not implement private Google Calendar API access, private iCal access, or a private calendar iframe as the primary UI without explicit user approval and a documentation update.

Server-side code (generators, the local server, any future endpoint) may hold secrets, but nothing it serves may expose private data. JSON it serves must already be normalized to the WidgetData contract, and errors must use the structured, public-safe `{ "error": { code, message, retryable } }` shape.

## Architecture

Widgets must not consume external API responses directly.

External APIs, generated JSON, mock data, and local date data must be converted into WidgetData in the service layer before rendering.

Keep provider-specific logic in services, adapters, generators, or the server. Keep Widget components focused on rendering data and states.

Do not let intermediate provider names become long-term architecture boundaries. `localDate`, `staticJson`, `staticManifest`, `openMeteo`, and Stocks' `mock` are adapter choices. Shared hooks, layouts, commands, and Widget components should depend on provider-neutral contracts such as WidgetData, WidgetService, WidgetDefinition, cache policy, and query policy.

If a temporary implementation starts becoming reusable, extract or rename the reusable part behind a provider-neutral utility before another Widget depends on it.

When adding or changing a Widget provider, update:

- The widget's `schema.ts` (settings and data zod schemas; TS types in `types.ts` are inferred from them, never hand-written)
- Service validation and mapping
- Contract tests
- dashboard.config.ts if the operational provider changes
- documents/ImplementationPlan.md or documents/ImplementationPlan_Addendum.md if the decision affects future work

## Layout Changes

For any UI change — widget layout, global styles (colors, borders, typography, spacing), or shared components — first create or update a comparison/debug HTML preview in documents/, perform a self-review against the change's goal, and then have the user review the preview before applying the change to the app.

For detail layout changes, preserve measurement probe classes described in the implementation documents and update tests when the probe contract changes.

Check the tablet target viewport, especially `1524 x 1016` CSS px, for clipping and overflow.

## Verification

Before committing code changes, run:

- npm run build
- npm run test:run
- npm run lint

Do not call real external APIs from unit or integration tests.

For dependency or lockfile changes, verify that package.json and package-lock.json are synchronized.
Do not add direct dependencies only to work around transitive lockfile issues.

## Git

Use small commits with one purpose.
Do not mix UI changes, CI fixes, dependency updates, documentation policy changes, and refactors in one commit.

Do not revert user or unrelated local changes unless explicitly requested.
