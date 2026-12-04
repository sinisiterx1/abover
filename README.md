# ABOVER

A calm place for your days, your people and the goals you share.

**Live:** https://abover-rqx5r0.freebuff.site
**Repo:** https://github.com/sinisiterx1/abover

ABOVER is a small social productivity app. It is not only for studying: use it for the gym,
office work, side projects, daily to-dos or a simple time schedule — and do it with friends.

## What is inside

- **Username accounts** — sign up and sign in with a username and password only. No email is
  collected, shown or mailed.
- **Home** — today’s focus, streak, weekly XP, friend wins, your spaces and the leaderboard top 3.
- **Tasks** — dated to-dos with priorities, categories, subtasks, search and filters.
- **Calendar** — month/week/day, date-only entries; dated tasks appear automatically through
  database triggers (no duplicate copies).
- **Notes** — rich text (Tiptap) with pin, archive and autosave.
- **Spaces** — invite-only groups with an invite link/code, live group chat, shared goals and a
  space leaderboard.
- **Friends** — search by username, send/accept requests, remove friends, open a friend’s profile.
- **Friend profiles** — avatar, status, bio, presence, XP, tasks done and recent completed tasks
  (only visible to accepted friends).
- **Chat** — real-time direct messages with friends plus every space room in one inbox.
- **Profile** — avatar upload, display name, status and bio. Uploading a new picture deletes the
  previous file from storage.
- **Leaderboard** — weekly and all-time, filtered to everyone or just friends. 10 XP per completed
  task.
- **Settings** — light/dark/system, six accents, animation toggle, sound-effect toggle, password
  change.
- **Sound + motion** — generated WebAudio feedback (no audio assets) and Framer Motion transitions,
  both switchable off.
- Responsive phone / tablet / desktop layout with touch-friendly targets.

## Stack

React 18 + TypeScript + Vite, Tailwind CSS, Framer Motion, lucide-react, Tiptap.
Supabase Postgres, Auth, Storage and Realtime. Hosted as a static SPA on Freebuff Sites.

## Accounts

Supabase Auth requires an email, so each username maps to a private synthetic address
(`<username>@abover.app`) created by the client. It is never stored on the profile, exposed by the
public profile view, or used to send mail. Email confirmation is disabled on the project so signup
returns a session immediately, and the minimum password length is 8.

Usernames are public, unique, lowercase and 3–20 characters (`a-z`, `0-9`, `_`). They are immutable
after signup because they are the login identifier.

## Data model

Applied migrations live in `supabase/migrations`:

- `0001_abover_schema.sql` — profiles, preferences, tasks/subtasks, calendar, notes, lists,
  notifications, RLS and calendar sync triggers.
- `0002_avatars_bucket.sql` — public avatar bucket with owner-scoped writes.
- `0003_social.sql` — opens registration, removes the single-account guard, adds `friendships`,
  `spaces`, `space_members`, `space_goals`, `messages`, `public_profiles`, `leaderboard`,
  `friend_activity`, `space_leaderboard`, RPCs (`abover_username_available`,
  `abover_send_friend_request`, `abover_respond_friend_request`, `abover_create_space`,
  `abover_join_space`, `abover_rotate_invite`) and adds chat/goals to Realtime.

Security is enforced in Postgres with RLS:

- Profiles are private rows; a public view exposes only `id, username, display_name, avatar_url,
  bio, status_text, last_seen, created_at`.
- Spaces and their goals/messages are readable only by members.
- Direct messages are readable only by sender and recipient, and can only be sent between accepted
  friends.
- Task rows stay private; `friend_activity` exposes completed tasks only to accepted friends.
- Invite codes are random, unique and resettable by the space owner.

## Local development

```bash
npm install
cp .env.example .env   # then fill in the two values
npm run dev
```

`.env` needs:

```
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

The anon key is safe in the browser because every table is protected by RLS. Never put a service
role key in a `VITE_` variable.

Build and typecheck:

```bash
npm run build     # tsc --noEmit && vite build
npm run typecheck
```

## Deployment

`deploy/manifest.json` points Freebuff Sites at `dist` with `spa: true`; `deploy/worker.js` serves
`env.ASSETS`. Deploy after `npm run build`, then publish the production environment.

## Verification performed

- `tsc --noEmit` and `vite build` pass.
- 18/18 API/RLS checks against the production Supabase project with three temporary accounts:
  username signup returns a session, duplicate username detection, profile creation, email never
  exposed by `public_profiles`, friend request → accept, space create → invite code → join, member
  chat posting/reading, friend DMs, non-friend DM rejected by RLS, non-member cannot read a space
  chat, and leaderboard reads.
- Test accounts and their data were deleted afterwards.
- The deployed site serves the rebuilt SPA (HTTP 200) and references the new bundle; the redesigned screens were not visually inspected in a browser.

## Known limitations

- **No password recovery.** Without an email there is no reset link; a forgotten password has to be
  reset by an administrator in Supabase Auth. This is the trade-off for username-only accounts.
- Chat uses Supabase Realtime and reconnects automatically, but there is no offline queue.
- Presence is approximate: “online” means the profile was seen in the last five minutes.
- Avatars are public images (unguessable paths); they are not access-controlled per friend.
- Messages are not end-to-end encrypted; they are protected by database RLS in transit and at rest.
- There is no push notification service; badges update while the app is open.
- Delivered as a Freebuff Sites deployment, not Vercel.
- The UI was built and API-tested; it was not clicked through end to end in a real browser after the
  redesign.
