# Blinkgrid church site

One site for every church: the web address decides which church it is (`stmarys.theblinkgrid.com`). It shows the church's name, logo and colours, its Bible text, its reading plan (the Daily Bible), and the language and reading settings. Nothing else.

This is a separate project from OriginalScript. It shares only the backend (Shalom's church routes). It shows no OriginalScript content, links or Donate page.

## Run

```powershell
npm install
$env:VITE_CHURCH_RESOLVE='stub'; npm run dev
```

Open `http://localhost:5173/en/?churchHost=active.church.test` (a sample church from `src/church/stubChurches.ts`). Without `VITE_CHURCH_RESOLVE` the site runs on `src/church/church.json`.

| Setting | Meaning |
| --- | --- |
| `VITE_CHURCH_RESOLVE=api` | Ask the backend which church this address is (live) |
| `VITE_CHURCH_RESOLVE=stub` | Use the test churches in `src/church/stubChurches.ts` |
| `VITE_API_URL` | The church backend's address |
| `VITE_SUPABASE_URL` | Supabase project URL for staff sign-in and the English KJV |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable key for that Supabase project |

### English KJV

The staff Bible text screen lists approved hosted English editions from the church catalog. Add an edition to `church.bible_editions` and import its text into `church.bible_verses` before making it available to staff. All English editions share the same Supabase settings.

The reader tries Supabase first, then an equivalent Bolls edition when available, then the browser cache. Both `bolls-kjv` and `kjv` use the hosted KJV with Bolls KJV as fallback. Other hosted English editions use their own cached chapters during an outage.

Apply `supabase/migrations/20261203000100_church_english_bible_reader.sql` before deploying the reader. After the deployed site can open the hosted `kjv` edition, run `supabase/rollout/switch_church_kjv.sql` to move the existing English KJV assignments over.

For local development against a separate KJV project, set both `VITE_DAILY_BIBLE_SUPABASE_URL` and `VITE_DAILY_BIBLE_SUPABASE_PUBLISHABLE_KEY` to override the reader connection.

The [eBible.org 1769 KJV VPL download](https://ebible.org/find/show.php?id=eng-kjv2006) is the source for the imported text. Run `node scripts/kjv-import.mjs <extracted-vpl.txt>` to verify the source counts and checksum. To seed another authorized database, apply the migration, then generate the import SQL with the same command plus `--sql` and run it with PostgreSQL.

## Check

```powershell
npx tsc --noEmit -p .
npm test
$env:VITE_CHURCH_RESOLVE='stub'; npm run build
npx playwright test --config=playwright.church.config.ts
npx playwright test --config=playwright.kjv.config.ts
```

## WhatsApp sharing for reading plans

The share button sends the reading plan PNG with the church dashboard URL as message text. The URL uses the current site and language and includes the selected church on the test site. Browsers without file sharing save the PNG and offer a WhatsApp link with the URL prefilled so the reader can attach the picture.

New shares use the dashboard URL directly. The preview service can still serve previously issued preview links.

## Where things are

- `src/Platform.tsx`: the shell (header, language menu, pages, settings, bottom bar)
- `src/church/`: church lookup by address, name, logo, colours, reader count (browser stand-in)
- `src/daily/`: the Daily Bible (reading plan, reader)
- `src/locales/`: English, Malayalam, Hindi text (every new line needs all three; `npm test` checks)
- `docs/CHURCH-COPY.md`, `docs/contracts/CHURCH-SETUP-contract.md`: older notes from when this lived inside OriginalScript. They still mention OriginalScript and the admin screens; read them for the church settings shape and the server contract, not for the site's pages.
- `src/staff/`: the staff area at `/staff` (sign-in, churches, plan, texts, readers)
- `docs/COPIED-AND-REMOVED.md`: what was copied from OriginalScript and what was removed (19-20 Nov 2026)
