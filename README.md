# Video Wizard

[![Next.js](https://img.shields.io/badge/Next.js-16.1-black)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue)](https://www.typescriptlang.org/)
[![Remotion](https://img.shields.io/badge/Remotion-4.x-purple)](https://www.remotion.dev/)
[![Python](https://img.shields.io/badge/Python-3.11-green)](https://www.python.org/)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)

Video Wizard is a local video editor for turning source clips and scripts into versioned projects. Select ranges in Shorts, edit layers and captions in the Designer, and export the saved revision with Remotion or HyperFrames. A local companion gives a linked Codex or Claude conversation the selected project context. Generated components can be reviewed, edited in the inspector and saved for reuse.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/el-frontend/video-wizard?style=social)](https://github.com/el-frontend/video-wizard/stargazers)
[![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)](#quick-start)

The studio uses a single Better Auth account for projects, media, tools and jobs.

Open [the in-app documentation](http://app.video-wizard.localhost:3000/docs) in
a running local instance for the first-project walkthrough, CLI commands, and
MCP setup for Codex and Claude Code.

## Studio tour

[![Play the Studio tour, from script to final cut](./docs/media/studio-tour.jpg)](./docs/media/studio-tour.mp4?raw=true)

[Watch the 60-second tour](./docs/media/studio-tour.mp4?raw=true) to see clip selection, captions, voice generation, and the final export. The tour features Spanish on-screen text and instrumental music.

## Agent skills

Launch Codex or Claude Code from the repository root to use the shared skills.
Invoke them in Codex with `$video-wizard-studio`, `$video-wizard-cli`, or
`$video-wizard-mcp`. In Claude Code, use `/video-wizard-studio`,
`/video-wizard-cli`, or `/video-wizard-mcp`.

- [Studio](./skills/video-wizard-studio/SKILL.md) guides browser workflows from source to export.
- [CLI](./skills/video-wizard-cli/SKILL.md) guides headless clipping and folder watching.
- [MCP](./skills/video-wizard-mcp/SKILL.md) guides request-scoped reads and proposals.

The [skills guide](http://app.video-wizard.localhost:3000/docs#skills) shows
how to combine the workflows and add a shared skill.

## What you get

| Feature                   | Route                                                        | What it does                                                                                                  |
| ------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| **Projects and Designer** | `/projects`, `/designer/[id]`                                | Import, edit, compare revisions and export MP4, keyframes and a dependency manifest.                          |
| **Shorts**                | `/shorts`                                                    | Turn measured source ranges into separate editable projects.                                                  |
| **Libraries**             | `/assets`, `/styles`, `/brands`, `/templates`, `/components` | Inspect media and publish or reuse pinned versions.                                                           |
| **Subtitle Generator**    | `/subtitle-generator`                                        | Upload or paste YouTube → transcribe (Whisper) → edit subtitles → pick from 9 templates → render via Remotion |
| **Video Wizard**          | `/video-wizard`                                              | Full pipeline: transcribe → GPT-4o scores 30-90s viral clips → render the winners                             |
| **Content Intelligence**  | `/content-intelligence`                                      | Paste a transcript → viral-clip analysis without uploading video                                              |
| **Job History**           | `/jobs`                                                      | Per-user list of every transcription / render / clip / analysis with status, progress and error messages      |
| **Remotion Studio**       | `/remotion`                                                  | Reserved endpoint (501 after authentication)                                                                  |

**Caption templates included:** viral, minimal, modern, default, highlight,
colorshift, hormozi, mrbeast, mrbeastemoji.

**Output formats:** vertical 9:16 (TikTok / Reels / Shorts), square 1:1,
portrait 4:5, landscape 16:9. Brand-kit overrides for logo, colors and
fonts apply to every template.

## Application theme

The [shared UI stylesheet](./packages/ui/src/styles/globals.css) defines the Video Wizard
application theme. The Dashboard, sidebar, Studio and existing tools use the same semantic
color tokens and Geist typography. Selectable video style packs and brand kits define the
colors and typography inside the video preview and exported media.

## Quick start

Configure PostgreSQL and two independent private secrets, run the migration and seed the workspace explicitly. Open <http://app.video-wizard.localhost:3000/signin>. New accounts can also register at `/signup`. Local Whisper and manual clips work without provider keys.

- [Install, migrate and sign in](./docs/authentication.md)
- [Docker Compose setup](./docs/DOCKER_SETUP.md)

Local verification uses `pnpm studio:doctor` and `pnpm studio:verify-media <mp4> <durationMs> <width> <height> <fps> audio`. The doctor reports installed versions and HTTP health. Codex actions and one ElevenLabs recording were observed through an existing conversation. Live Claude continuation remains pending organization authorization. The repository uses MIT; Remotion has separate licensing terms. [Integrated acceptance](docs/verification/studio-integral.md) · [Design decisions](docs/verification/studio-decisions.md).

### Verify subtitle timing from a clean checkout

Use Node.js 22.12 or newer and the pnpm version pinned in `package.json` (10.15.0).
From the repository root, install the lockfile and run the focused component and export checks.

```sh
pnpm install --frozen-lockfile
pnpm --filter web test subtitle-editor.test.tsx legacy-timing.test.ts subtitle-export.test.ts
pnpm --filter web typecheck
```

The component fixture checks two captions one millisecond apart across a minute boundary.
This verification runs without a database, media renderer, provider account, or environment file.
Use the Studio setup above for the full editing and render workflow.

For the engineering workflow and the hackathon walkthrough from requirements to merge, see [Ticket-to-PR verification](docs/verification/qodo-review-workflow.md).

## Architecture

```
apps/
├── web/                Next.js 16 + TS — UI, /api routes, queue worker
├── processing-engine/  Python + FastAPI — Whisper, FFmpeg, MediaPipe
├── remotion-server/    Isolated preview and export service
├── hyperframes-worker/ Native HTML/GSAP compiler adapter
└── companion/          Local assistant transport and receipts
packages/
└── remotion-compositions/  9 caption templates as React components
```

Three highlights worth knowing:

- **Screaming architecture** — file structure tells you what the app does.
  `features/video/` is "I handle video processing"; `server/services/`
  owns business logic; API routes are HTTP-only.
- **Real task queue** — long renders go through `task_queues` /
  `queue_tasks` Postgres tables. The worker (`pnpm worker`) claims tasks
  atomically via `SELECT ... FOR UPDATE SKIP LOCKED`, retries with
  exponential backoff, and forwards Remotion's per-frame progress to the
  user-facing job row so `/jobs` stays live.
- **Better Auth + Drizzle** — email/password accounts, database sessions and scoped service credentials. Media downloads and preview snapshots are owner-scoped.

Full details: [AGENTS.md](./AGENTS.md) (architecture & conventions),
[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) (system overview).

## Tech stack

- **Frontend:** Next.js 16 (App Router, Turbopack), TypeScript strict,
  Tailwind v4, shadcn-style components, Vercel AI SDK + GPT-4o,
  Better Auth 1.7.27.
- **Database:** PostgreSQL 17 + Drizzle ORM (`pnpm db:generate` /
  `db:migrate` / `db:studio`).
- **Queue / worker:** Postgres-backed (no Redis), drained by a
  standalone `tsx` script (`pnpm --filter web worker`).
- **Backend:** Python 3.11 + FastAPI, OpenAI Whisper, MediaPipe,
  FFmpeg.
- **Render:** Remotion 4, Express job queue.
- **Tooling:** pnpm + Turborepo, Husky + lint-staged + commitlint
  (Conventional Commits).

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md). The TL;DR:

1. Follow the [local setup](./docs/DOCKER_SETUP.md).
2. Sign in and open a project.
3. Pick something from the
   [`good first issue`](https://github.com/<owner>/<repo>/labels/good%20first%20issue)
   label or one of the suggested high-leverage areas in CONTRIBUTING.md.
4. Conventional Commits, focused PRs, screenshots for UI changes.

Ground rules live in [AGENTS.md](./AGENTS.md): no `any`, business logic
stays in services, long work goes through the queue.

## Documentation map

- [AGENTS.md](./AGENTS.md) — full architecture, API reference, all conventions
- [CONTRIBUTING.md](./CONTRIBUTING.md) — setup, PR flow, where to start
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — system overview
- [docs/COMMIT_CONVENTIONS.md](./docs/COMMIT_CONVENTIONS.md) — Conventional Commits
- [docs/DOCKER_SETUP.md](./docs/DOCKER_SETUP.md) — Docker setup notes
- [docs/HUSKY_SETUP.md](./docs/HUSKY_SETUP.md) — Git hooks
- [docs/SUBTITLE_TIMING_ADJUSTMENT.md](./docs/SUBTITLE_TIMING_ADJUSTMENT.md) — caption sync tuning

## License

[MIT](./LICENSE) © Video Wizard Contributors.
