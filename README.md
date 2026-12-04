# ABOVER

A quiet, complete personal productivity space: calendar, custom lists and tables, examinations, tasks, checklists, notes, profile and settings — built as one coherent application rather than a collection of trackers.

**Live:** https://abover-rqx5r0.freebuff.site
**Repository:** https://github.com/sinisiterx1/abover

---

## What's inside

| Area | What it does |
| --- | --- |
| **Calendar** | Month / week / day views, navigation, today highlighting, multiple entries per date, entry details, create–edit–delete, live updates. Entries are date-based (no start/end times). |
| **Lists & tables** | Unlimited custom lists, each with a real editable table: add/rename/reorder/delete columns and rows, text / checkbox / number / date cells, debounced autosave, checkbox progress. |
| **Examinations** | Add, edit, delete, upcoming + past sections, countdown, description and extra details. Each examination is synchronised to the calendar by the database. |
| **Tasks** | Priorities, due dates, descriptions, subtasks, categories, search, pending/completed filters, grouped by overdue/today/week/later. Dated tasks appear on the calendar. |
| **Checklists** | Unlimited checklists with items, reordering, completion tracking and progress bars. |
| **Notes** | Rich text (headings, lists, task lists, quotes, bold/italic/strike), autosave, pin, archive, search. |
| **Dashboard** | Greeting, today's entries, pending work, next examination countdown, mini calendar, recent lists, checklist progress, quick actions. |
| **Profile** | Avatar upload (Supabase Storage), display name, username, bio, account details, password reset. |
| **Settings** | Light/dark/system theme, six accent palettes, animation toggle, week start, default calendar view, reminders, full JSON data export, security. |
| **Global extras** | Global search (⌘K / Ctrl+K), quick-add (N), notification centre, keyboard shortcuts, designed empty states and loading states. |

## Tech

- **React 18 + TypeScript + Vite 5**
- **Tailwind CSS** with a custom design-token layer (light and dark, six accents)
- **Supabase** — Postgres, Auth, Storage, Row Level Security
- **date-fns**, **Framer Motion**, **Lucide**, **Tiptap**
- Hosted as a static Vite build on **Freebuff Sites** (Cloudflare Workers + assets). No Vercel account was connected to this workspace, so the Vercel route was not used.

## Architecture

```
src/
  components/
    calendar/      entry detail modal shared with the dashboard
    layout/        app shell, sidebar, mobile nav, global search, quick add, notifications
    ui/            design-system primitives and modals
  context/         AuthContext, SettingsContext, ToastContext
  lib/             supabase client, types, helpers, hooks
  pages/           one file per feature area
supabase/migrations/
  0001_abover_schema.sql    tables, indexes, RLS, triggers, RPCs
  0002_avatars_bucket.sql   storage bucket + policies
deploy/            Worker entry + Sites manifest
```

### Database design

Fifteen tables: `profiles`, `preferences`, `calendar_entries`, `examinations`, `task_categories`, `tasks`, `subtasks`, `checklists`, `checklist_items`, `notes`, `personal_lists`, `list_columns`, `list_rows`, `list_cells`, `notifications`.

- Every owned row carries `user_id` with a foreign key to `auth.users` (`on delete cascade`).
- Child tables (`subtasks`, `checklist_items`, `list_columns`, `list_rows`, `list_cells`) enforce ownership through their parent in RLS.
- RLS is enabled on every table: `user_id = auth.uid()`. Anonymous reads return nothing and writes are rejected.
- `calendar_entries` has a unique constraint on `(user_id, source_type, source_id)` and database triggers keep examination and task entries in sync. There is one calendar row per source item — never a manual duplicate.
- Deleting an examination or task deletes its calendar row via trigger; deleting a list cascades its columns, rows and cells.

### Single-account model

ABOVER is designed for one owner:

- A database trigger on `auth.users` rejects any second signup.
- `/login` calls `abover_has_account()` and shows **Create your account** only when no account exists; afterwards it is login-only.
- Sessions persist via Supabase Auth (`persistSession`, `autoRefreshToken`) and restore automatically on reload.
- Password recovery uses Supabase's reset email flow (`/forgot-password` → `/reset-password`).

The ownership model (`user_id = auth.uid()`) is already multi-user-ready if that ever changes.

## Local development

```bash
npm install
cp .env.example .env     # then fill in the two values
npm run dev              # http://localhost:3000
```

### Environment variables

| Variable | Where to find it |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase → Project Settings → API → Project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase → Project Settings → API → anon / publishable key |

Both are public browser values; security comes from RLS. **Never** put a `service_role` key in this project — nothing needs it.

### Database

Apply the files in `supabase/migrations/` in order (SQL editor or Supabase CLI). The project is already migrated.

### Build

```bash
npm run typecheck
npm run build
```

## Deployment

The site is a static SPA with a tiny Worker that serves `env.ASSETS`:

- `deploy/worker.js` — asset fetch handler
- `deploy/manifest.json` — entrypoint, compatibility date, `assetsDirectory: ../dist`, `spa: true`

```bash
npm run build
# then deploy deploy/manifest.json with the Sites deployer
```

Environment variables are inlined by Vite at build time. The deployed build was produced from the project's `.env`.

## Verification performed

Automated end-to-end checks ran against the production Supabase project with a temporary confirmed account (removed afterwards), plus a production build:

```
32/32 checks passed
```

Covered: password sign-in, session refresh, trigger-created profile/preferences, examination → calendar create/update/delete, task → calendar create/update/clearing, subtasks, categories, list + column + row creation, cell upsert idempotency (no duplicate cells), checklist item toggling, note create/update, profile and preference persistence, reminder RPC, second-signup rejection, anonymous RLS read/write denial, cascade deletes.

Also verified: `tsc --noEmit` clean, `vite build` succeeds, deployed site loads.

Not verified by automation: clicking through every UI flow in a browser (see limitations).

## Known limitations

- **One account only, by design.** Registration is permanently closed after the first account.
- **Email confirmation:** the Supabase project uses its default auth settings. If "Confirm email" is enabled you will receive a confirmation link; because no custom Site URL was configured in the Supabase dashboard, the redirect after confirming may land on `localhost`. The account is confirmed either way — open the deployed site and sign in. To skip confirmation entirely, turn off *Authentication → Providers → Email → Confirm email* in Supabase.
- **Backup is export-only.** Settings downloads a complete JSON backup; importing a backup is not implemented.
- **Reminders are in-app.** The notification centre is generated on demand from upcoming examinations and due tasks; there are no push/email notifications and no service worker.
- **No offline queue.** Failed writes surface an error toast and autosave retries on the next edit; there is no background sync.
- **Free-tier Supabase** projects pause when idle and resume on the next request.
