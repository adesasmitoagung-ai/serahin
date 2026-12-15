# serahin.ai

Brand is configurable via `NEXT_PUBLIC_BRAND_NAME`.

Multi-tenant SaaS that runs an AI content team: research from 3 sources (book KB, viral formats, DM/WA),
daily plan, scripts, QC, one approval gate, AI Twin video (HeyGen), and scheduler hand-off with attribution codes.
Tenant #1 is Fight For It; every other client is a new tenant with its own config, not new code.

## Architecture

```
Next.js (App Router) ── Supabase Auth (magic link) ── RLS on every table
        │
        ├─ Server actions (as the signed-in user, RLS)      → enqueue jobs
        └─ Worker (/api/worker, cron every minute)
              └─ claims jobs (any tenant) → runs each in a tx scoped by
                 `set local app.tenant_id` as role agent_runtime (no service_role, no DELETE)
                    └─ agents = configs on one runtime (src/lib/agents/registry.ts)
                       strict JSON contracts (zod) → gateway layer (APIMart / SumoPod / OpenRouter)
```

| Layer | Where |
| --- | --- |
| Schema, RLS, agent role, RPCs | `supabase/migrations/` |
| Tenant isolation tests | `supabase/tests/` (`npm run test:db`) |
| AI gateway (pluggable, fallback, cost in IDR) | `src/lib/ai/providers.ts` |
| Agents + contracts | `src/lib/agents/` |
| Job handlers (pipeline) | `src/lib/jobs/handlers.ts` |
| HeyGen v3 | `src/lib/video/heygen.ts` |
| Attribution (UTM + WA code like `FFI-TT-012`) | `src/lib/publish/attribution.ts` |

### Pipeline (job kinds)

`kb_embed` → `book_research` / `viral_scout` / `conversation_miner` → `plan_day` → `write_script` → `qc`
→ **human approval** → `produce` (HeyGen for `video_avatar`, operator brief for other formats) → `video_poll`
→ `build_publications` → CSV export for the scheduler → mark scheduled / published.

QC is deterministic first (forbidden phrases, every quote must exist verbatim in the tenant's KB, length), then an LLM check.
Blocked scripts are rewritten automatically up to 2 times. Planning pauses when pending approvals exceed `approval_policy.max_pending`.

### Automated research (Apify + YouTube Data API)

Job `research_harvest` (button on Riset, or schedule it): for the tenant's `research.hashtags` / `keywords`
it pulls TikTok (Apify `clockworks~tiktok-scraper`), Instagram Reels (`apify~instagram-hashtag-scraper`) and
YouTube Shorts (official Data API), ranks outliers (views vs the author's own followers and vs the batch median),
has Viral Scout extract the *format* only, then scrapes comments of the top posts and mines audience language.
Guards: per-tenant monthly budget in IDR (`research.monthly_budget_idr`), max $2 per actor run (`maxTotalChargeUsd`),
`maxItems` caps, 24h cache per query, every run logged in `agent_runs` as `research:<source>`. Actor ids and price
estimates are env-overridable. No video is downloaded or reposted.

### Tenant isolation

- Every business table has `tenant_id` and RLS. Humans: `app.is_member(tenant_id)`; approvals need role owner/admin/approver.
- Agents/workers log in as `agent_runtime`: SELECT/INSERT/UPDATE only, and policies expose only rows of `app.current_tenant()`,
  which is set per transaction. Without a scope it sees nothing.
- Storage: private bucket `tenant-files`, objects under `<tenant_id>/…`, policies check membership of that folder.
- Vector search `app.match_kb_chunks` filters by the scoped tenant (and RLS applies).
- The tenant id for writes always comes from the server (URL slug → RLS-visible tenant), never from form input.
- `npm run test:db` proves: user B cannot read/insert/update tenant A; agent scoped to A cannot see or write B; no scope = no rows; no DELETE for agents; anon blocked.

## Setup

1. **Supabase**: apply `supabase/migrations/*.sql` in order (SQL editor or `supabase db push`).
2. **Agent role password** (keep it out of git): `alter role agent_runtime with login password '<secret>';`
   then set `AGENT_DATABASE_URL` with user `agent_runtime.<project-ref>` on the pooler.
3. **Auth**: enable Email (magic link); set Site URL and redirect `https://<domain>/auth/callback`.
4. **Env**: copy `.env.example` to `.env.local` (and to Vercel). Model ids must match the gateway's catalogue exactly.
5. **Cron** (every minute) via Supabase `pg_cron` + `pg_net`:
   ```sql
   select vault.create_secret('<CRON_SECRET>', 'cron_secret');
   select cron.schedule('serahin-worker', '* * * * *', $$
     select net.http_post(
       url := 'https://<domain>/api/worker',
       headers := jsonb_build_object('Authorization', 'Bearer ' ||
         (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'))
     ) $$);
   ```
   Actions also kick the worker right after each request, so cron is the safety net.
6. **First tenant**: sign in → "Tenant baru" (slug `fight-for-it`, prefix `FFI`) → Pengaturan (voice, offer, avatar ids) →
   Knowledge base (upload the book) → Riset → Rencana → Approval → Produksi → Jadwal.

Production deploy step-by-step: [docs/DEPLOY.md](docs/DEPLOY.md).

## Local checks

```bash
npm run typecheck && npm run lint && npm run build
npm run test:db                     # needs Postgres 16 + pgvector; run as a non-root user
# end-to-end pipeline with mocked AI + HeyGen: see scripts/e2e-local.ts and scripts/mock-providers.mjs
# Instagram posting end-to-end with a mocked Instagram API: see scripts/e2e-instagram.ts
```

## Not in this slice (next)

- Direct YouTube upload (OAuth per channel) and TikTok API after audit. Instagram posting via Instagram Login is in beta (docs/INSTAGRAM.md); other platforms still use the scheduler CSV.
- WhatsApp/IG DM closer, metrics ingestion, self-serve billing, per-tenant API keys in Vault.
- Persisting HeyGen outputs into tenant storage (HeyGen URLs expire).
