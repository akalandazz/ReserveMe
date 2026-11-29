# graphify
- **graphify** (`.claude/skills/graphify/SKILL.md`) - any input to knowledge graph. Trigger: `/graphify`
When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

# Agents (`.claude/agents/`)
One owner per area; an agent hands work outside its area to the owner instead of editing it.

| Agent | Owns | Read-only? | Use for |
|---|---|---|---|
| `architect` | `.claude/plans/`, `docs/adr/` | yes (source) | cross-cutting design: tenancy, delivery model, RLS, 152-ФЗ, deploy order |
| `frontend` | `src/**`, `*.html`, `vite.config.*` | no | UI, CSS tokens, client stores, `telegram.js` |
| `backend` | `supabase/**`, `scripts/**` | no | schema/RLS/RPCs, Edge Function routes, bots, reminders |
| `qa` | `e2e/**`, `playwright.config.js` | no (tests only) | unit / integration / mobile-chromium specs, `fake-supabase.js` |
| `reviewer` | — | yes | before every commit/PR: invariants + ownership check |

Flow: architect plan → backend (schema first) ∥ frontend → qa → reviewer. The Supabase MCP is
read-only (`.mcp.json`); no agent deploys or sets secrets.
