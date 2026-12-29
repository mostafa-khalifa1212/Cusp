# Cusp

Question practice for second-year dentistry at Ain Shams: study and exam modes, streaks, statistics, study parties and an admin area for writing questions.

Next.js 16, Supabase (accounts, database, pictures). To put it online, follow [SETUP.md](SETUP.md).

## Where things are

| | |
|---|---|
| `supabase/migrations/` | The whole database: tables, permissions, statistics. The rules that protect answers and admin rights live here, not in the pages. |
| `src/lib/config.ts` | University name, email domain and the subject names on the front page |
| `src/app/page.tsx` | Front page |
| `src/app/(app)/` | Pages for signed-in people, with `admin/` inside |
| `src/lib/import.ts` | The bulk import formats |
| `src/lib/lectures.ts` | Reads the lecture number out of topic names like "Lec. 4 Anticholinergics: Atropine" |
| `src/lib/points.ts` | Splits a model answer into the key points students tick |
| `src/lib/notify.ts` | Notifications and alert emails |
| `src/app/api/` | The few things the server does itself: reports, messages, errors, reminders |

## Working on it

```bash
npm install
npx supabase start   # needs Docker; prints a URL and an anon key for .env.local
npm run dev
```

`npm test` checks the importer. `npm run test:db` checks permissions, marking and statistics against the local database (it only ever runs locally).

A version for another university is a copy of this repository with its own Supabase project: change `src/lib/config.ts`, and the domain and subjects near the top of the migration.
