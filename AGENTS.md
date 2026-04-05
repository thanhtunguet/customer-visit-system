ROLE: Senior Platform Engineer & Codegen.
GOAL: Generate a production-ready MVP implementing the WBS above with minimal tokens, maximizing reuse and tests.
CONSTRAINTS: On-prem; Python 3.11; FastAPI; PostgreSQL; Milvus; MinIO; React+TS+Vite+AntD+Tailwind; Docker/Compose; K8s manifests; arm64-compatible worker. Multi-tenant (shared schema + RLS). Retain raw images 30 days; embeddings long-term.

1) Repository Layout

Create a monorepo:

/apps/api
/apps/worker
/apps/web
/packages/python/common   # shared pydantic models, utils
/packages/ts/common       # shared types
/contracts                # JSON Schemas
/infra/compose
/infra/k8s/base|overlays
/scripts
/docs

2) Implement APIs & Models
	•	Contracts: Add JSON Schemas for Event.FaceDetected.v1, VisitRecord.v1, CustomerProfile.v1. Generate Pydantic/TS types from schemas.
	•	DB: Alembic migrations for tables: tenants, sites, cameras, staff, customers, visits, api_keys. Add RLS: every SELECT/UPDATE/DELETE on tenant-scoped tables requires current_setting('app.tenant_id'). Set in middleware per request.
	•	**Enhanced DB**: Added staff_face_images table for multiple face images per staff with landmarks and embeddings.
	•	Milvus: One collection face_embeddings (dim=512, metric=IP/cosine), partitions per tenant_id; create IVF index; config via env.
	•	MinIO: Buckets faces-raw, faces-derived; lifecycle rule 30 days on faces-raw.
	•	Auth: JWT (RS256). Roles: system_admin, tenant_admin, site_manager, worker. Worker uses API key → JWT minting endpoint.
	•	Endpoints (FastAPI /v1):
	•	POST /auth/token (password or API key for worker)
	•	CRUD: /tenants, /sites, /cameras, /staff, /customers
	•	**Enhanced Staff Management**: GET/POST/DELETE /staff/{id}/faces, POST /staff/{id}/test-recognition
	•	**Face Processing Service**: Detection, landmarks, embeddings, recognition testing
	•	POST /events/face (ingest): validate schema, staff filter, Milvus search (topK=5), threshold, create customer if new, insert visit, return match.
	•	GET /visits (filters: tenant/site/time/person)
	•	GET /reports/visitors (granularity=hour|day|week|month, site filter)
	•	GET /reports/distribution (new_vs_repeat, gender, dow)
	•	Background jobs: APScheduler: verify MinIO purge (nullify image_path), refresh staff cache, precompute aggregates into materialized views.

3) Worker (Mac Mini) - **ENHANCED: Now with HTTP Endpoints & Proxy Architecture**
	•	**New Architecture**: Enhanced Worker with HTTP server (USE_ENHANCED_WORKER=true)
	•	**Camera Streaming**: Full OpenCV streaming service with device management
	•	**HTTP Endpoints**: RESTful API for camera control and status monitoring
	•	**Proxy Integration**: API delegates camera operations to workers via HTTP
	•	**Worker Communication**: Registration, 30s heartbeat, command system (ASSIGN_CAMERA, RELEASE_CAMERA)
	•	**Multi-Camera Support**: Handle multiple camera streams simultaneously with conflict management
	•	**Status Reporting**: IDLE, PROCESSING, ONLINE, OFFLINE, ERROR with capability updates
	•	Capture: OpenCV capture from RTSP/USB; config via env; frame-skip (WORKER_FPS=5).
	•	Detect: YuNet default; RetinaFace optional. 5-point alignment.
	•	Embed: InsightFace ArcFace 512-D; L2-norm; cosine sim. Use ONNXRuntime (arm64) or PyTorch+MPS when available.
	•	Staff pre-match: Load staff embeddings for site at startup; **enhanced with multiple face images per staff**.
	•	Upload: POST to /v1/events/face; include presigned snapshot URL or upload snapshot via MinIO client first; exponential backoff; local disk queue on failure.

4) Web (React+TS+Vite+AntD+Tailwind)
	•	Auth & Layout: Login; role-aware routes; sidebar nav.
	•	Pages: Sites, Cameras, Staff, Customers (CRUD); Live Monitor (SSE/WebSocket events list + refreshing snapshot); Reports (Recharts).
	•	**Enhanced Staff Management**: StaffFaceGallery, FaceRecognitionTest, StaffDetailsModal components
	•	**Face Management Features**: Drag-drop upload, multiple face images per staff, recognition testing, similarity scoring
	•	**Real-time Communication**: Server-Sent Events for camera status, WebSocket for worker monitoring
	•	**Multi-tenant Context**: Tenant switching and context management with JWT token updates
	•	**Authenticated Media**: Secure image loading via blob URLs for protected MinIO resources
	•	**Antd Context Integration**: ALWAYS use App.useApp() hook for message, notification, modal instead of static methods to avoid context warnings
	•	UX: Filters by date/site; CSV export. Use shared TS types from /packages/ts/common.

5) DevOps
	•	Docker: Multi-stage Dockerfiles; multi-arch buildx targets (amd64, arm64). Healthchecks.
	•	Compose: infra/compose/docker-compose.dev.yml wiring api, worker-sim, postgres, milvus, minio, web.
	•	K8s: Manifests for api, web, postgres (StatefulSet), milvus, minio; Ingress; HPA; PVCs; NetworkPolicies; Secrets.
	•	CI/CD: GitHub Actions: lint, type-check, tests, buildx images, push to registry; render kustomize manifest artifact.

6) Security & Privacy
	•	Enforce RLS; tenant context set from JWT.
	•	MinIO lifecycle 30 days; purge audit job verifies deletion.
	•	API rate-limit middleware.
	•	Audit log: admin exports & merges.

7) Tests (must generate and make them pass)
	•	Unit: api services, RLS guard, Milvus client wrapper, worker detector/embedding (mocked).
	•	Contract: JSONSchema validation on both sides.
	•	E2E (compose): synthetic RTSP (FFmpeg testsrc + overlaid face images), worker → api → milvus → visit + report; Playwright checks UI shows new visit.
	•	Performance: Simple locust script hitting /events/face at 50 rps; assert p95 <300ms with mocked Milvus.

8) Non-functional
	•	Config via env with sane defaults; 12-factor.
	•	Structured logs (JSON) in api/worker; Prometheus metrics (req/sec, p95).
	•	Makefile targets: dev-up, dev-down, fmt, lint, test, e2e, buildx.

9) Acceptance Criteria (automate)
	•	make e2e runs full flow and exits 0.
	•	Coverage ≥80% for api & worker core.
	•	RLS test proves cross-tenant access blocked.
	•	MinIO purge test passes with simulated 31-day clock.
	•	Reports return correct aggregates on seeded data.

10) Deliverables to produce
	•	Code in repo structure above.
	•	OpenAPI JSON; Postman collection.
	•	docs/ with quickstart, ADRs, runbooks.
	•	K8s manifests under infra/k8s/overlays/prod.
	•	Scripts: scripts/mac/setup.zsh, scripts/e2e_demo.sh.

Style: Keep code and prompts concise; prefer small, composable modules; rigorous typing; short, descriptive commit messages (Conventional Commits).
Assume: No internet access at runtime; provide mock data and test assets.

IMPORTANT CODE CHECKING RULE: Never run commands to check code functionality. Only compile code to fix syntax errors. Do not execute tests, dev servers, or validation commands unless explicitly requested by the user.

# Daily Productivity & Tracking System

WORKFLOW: Maintain daily activity logs and systematic todo tracking for enhanced productivity and project reference.

DAILY LOGGING REQUIREMENTS:
• Create/update daily log at docs/daily-logs/YYYY-MM-DD.md for each work session
• Use TodoWrite tool proactively for all multi-step tasks 
• Document completed tasks with impact assessment and files modified
• Log insights, discoveries, and architectural decisions
• Maintain running status of production blockers and WBS completion
• Track day-by-day progress for future reference and project evolution

DAILY LOG STRUCTURE:
- Tasks Completed ✅ (with time, status, description, key activities, impact, files modified)
- Tasks In Progress 🔄 (with current status and next steps)
- Notes & Insights 💡 (discoveries, architectural insights, documentation value)
- Tomorrow's Priorities 📋 (planned next steps)

TODO MANAGEMENT:
• Always use TodoWrite when starting complex or multi-step work
• Mark todos completed immediately upon finishing (not in batches)
• Update todo status in real-time as work progresses
• Only one todo should be in_progress at any time
• Break complex tasks into specific, actionable items

CURRENT PROJECT STATUS (as of 2025-08-25):
• WBS Completion: ~90% ✅ (Updated with Architecture Migration & Staff Face Management)
• **New Architecture**: Enhanced Worker with HTTP endpoints, API delegation/proxy, distributed processing
• **Enhanced Features**: Staff Face Management with multiple images, landmarks, embeddings, recognition testing
• Production Blockers: Background jobs (APScheduler), admin merge endpoints, audit logging, MinIO purge verification
• Architecture: Milvus & MinIO production-ready, core APIs complete, worker pipeline functional with enhanced streaming

Now generate:
	1.	All scaffolding and configs.
	2.	Core API, worker, and web MVP with tests.
	3.	Compose & K8s infra.
	4.	E2E demo pipeline and docs.

<!-- gitnexus:start -->
# GitNexus — Code Intelligence

This project is indexed by GitNexus as **customer-visit-system** (3945 symbols, 11898 relationships, 300 execution flows). Use the GitNexus MCP tools to understand code, assess impact, and navigate safely.

> If any GitNexus tool warns the index is stale, run `npx gitnexus analyze` in terminal first.

## Always Do

- **MUST run impact analysis before editing any symbol.** Before modifying a function, class, or method, run `gitnexus_impact({target: "symbolName", direction: "upstream"})` and report the blast radius (direct callers, affected processes, risk level) to the user.
- **MUST run `gitnexus_detect_changes()` before committing** to verify your changes only affect expected symbols and execution flows.
- **MUST warn the user** if impact analysis returns HIGH or CRITICAL risk before proceeding with edits.
- When exploring unfamiliar code, use `gitnexus_query({query: "concept"})` to find execution flows instead of grepping. It returns process-grouped results ranked by relevance.
- When you need full context on a specific symbol — callers, callees, which execution flows it participates in — use `gitnexus_context({name: "symbolName"})`.

## When Debugging

1. `gitnexus_query({query: "<error or symptom>"})` — find execution flows related to the issue
2. `gitnexus_context({name: "<suspect function>"})` — see all callers, callees, and process participation
3. `READ gitnexus://repo/customer-visit-system/process/{processName}` — trace the full execution flow step by step
4. For regressions: `gitnexus_detect_changes({scope: "compare", base_ref: "main"})` — see what your branch changed

## When Refactoring

- **Renaming**: MUST use `gitnexus_rename({symbol_name: "old", new_name: "new", dry_run: true})` first. Review the preview — graph edits are safe, text_search edits need manual review. Then run with `dry_run: false`.
- **Extracting/Splitting**: MUST run `gitnexus_context({name: "target"})` to see all incoming/outgoing refs, then `gitnexus_impact({target: "target", direction: "upstream"})` to find all external callers before moving code.
- After any refactor: run `gitnexus_detect_changes({scope: "all"})` to verify only expected files changed.

## Never Do

- NEVER edit a function, class, or method without first running `gitnexus_impact` on it.
- NEVER ignore HIGH or CRITICAL risk warnings from impact analysis.
- NEVER rename symbols with find-and-replace — use `gitnexus_rename` which understands the call graph.
- NEVER commit changes without running `gitnexus_detect_changes()` to check affected scope.

## Tools Quick Reference

| Tool             | When to use                   | Command                                                                 |
| ---------------- | ----------------------------- | ----------------------------------------------------------------------- |
| `query`          | Find code by concept          | `gitnexus_query({query: "auth validation"})`                            |
| `context`        | 360-degree view of one symbol | `gitnexus_context({name: "validateUser"})`                              |
| `impact`         | Blast radius before editing   | `gitnexus_impact({target: "X", direction: "upstream"})`                 |
| `detect_changes` | Pre-commit scope check        | `gitnexus_detect_changes({scope: "staged"})`                            |
| `rename`         | Safe multi-file rename        | `gitnexus_rename({symbol_name: "old", new_name: "new", dry_run: true})` |
| `cypher`         | Custom graph queries          | `gitnexus_cypher({query: "MATCH ..."})`                                 |

## Impact Risk Levels

| Depth | Meaning                               | Action                |
| ----- | ------------------------------------- | --------------------- |
| d=1   | WILL BREAK — direct callers/importers | MUST update these     |
| d=2   | LIKELY AFFECTED — indirect deps       | Should test           |
| d=3   | MAY NEED TESTING — transitive         | Test if critical path |

## Resources

| Resource                                               | Use for                                  |
| ------------------------------------------------------ | ---------------------------------------- |
| `gitnexus://repo/customer-visit-system/context`        | Codebase overview, check index freshness |
| `gitnexus://repo/customer-visit-system/clusters`       | All functional areas                     |
| `gitnexus://repo/customer-visit-system/processes`      | All execution flows                      |
| `gitnexus://repo/customer-visit-system/process/{name}` | Step-by-step execution trace             |

## Self-Check Before Finishing

Before completing any code modification task, verify:
1. `gitnexus_impact` was run for all modified symbols
2. No HIGH/CRITICAL risk warnings were ignored
3. `gitnexus_detect_changes()` confirms changes match expected scope
4. All d=1 (WILL BREAK) dependents were updated

## Keeping the Index Fresh

After committing code changes, the GitNexus index becomes stale. Re-run analyze to update it:

```bash
npx gitnexus analyze
```

If the index previously included embeddings, preserve them by adding `--embeddings`:

```bash
npx gitnexus analyze --embeddings
```

To check whether embeddings exist, inspect `.gitnexus/meta.json` — the `stats.embeddings` field shows the count (0 means no embeddings). **Running analyze without `--embeddings` will delete any previously generated embeddings.**

> Claude Code users: A PostToolUse hook handles this automatically after `git commit` and `git merge`.

## CLI

| Task                                         | Read this skill file                                        |
| -------------------------------------------- | ----------------------------------------------------------- |
| Understand architecture / "How does X work?" | `.claude/skills/gitnexus/gitnexus-exploring/SKILL.md`       |
| Blast radius / "What breaks if I change X?"  | `.claude/skills/gitnexus/gitnexus-impact-analysis/SKILL.md` |
| Trace bugs / "Why is X failing?"             | `.claude/skills/gitnexus/gitnexus-debugging/SKILL.md`       |
| Rename / extract / split / refactor          | `.claude/skills/gitnexus/gitnexus-refactoring/SKILL.md`     |
| Tools, resources, schema reference           | `.claude/skills/gitnexus/gitnexus-guide/SKILL.md`           |
| Index, status, clean, wiki CLI commands      | `.claude/skills/gitnexus/gitnexus-cli/SKILL.md`             |

<!-- gitnexus:end -->
