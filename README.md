# Expense Tracker (offline-first, NPR, Bikram Sambat)

A fast, 100% offline expense tracker built with Expo SDK 58, Expo Router, and `expo-sqlite`. Type or say “250 lunch cash yesterday” and save it in one tap.

## Run

```bash
npm install
npx expo start          # scan the QR code with Expo Go (voice falls back to a toast)
npx expo run:android    # dev build: needed for voice input (expo-speech-recognition)
npx expo run:ios        # macOS only
```

## Checks

```bash
npm run typecheck       # tsc --noEmit
npm test                # jest (parser, currency, B.S. dates, export); runs with TZ=Asia/Kathmandu
npx expo lint
```

## How it works

- **Money** is stored as integer paisa. `src/utils/currency.ts` parses strings without float math and formats amounts as `Rs. 1,25,000.50`.
- **Dates** are stored as ISO-8601 UTC. `src/utils/bsDate.ts` is the only module that touches the B.S. converter (`nepali-date-converter`, B.S. 2000–2090; see below). Calendar days use the device's local timezone.
- **Parser**: `src/utils/expenseParser.ts` is a pure function. It handles the amount (`1,200`, `Rs.99.50`, `1.5k`), the date (`today`, `yesterday`, `hijo`, `day before yesterday`, weekdays, `last friday`), the account (from name words and aliases like `esewa` and `khalti`), the category (the matched keyword with the highest `usage_count`), and the note.
- **Auto-learning**: if you change the category chip before saving, the keyword is upserted into `keyword_mappings`. Accepted guesses bump `usage_count`.
- **DB**: `src/db/` holds versioned migrations (`PRAGMA user_version`), an idempotent seed, and repositories. UI code never writes SQL.
- **i18n**: the DB stores keys (`cat_food`, `acc_cash`). Display text lives in `src/constants/labels.ts`.
- **Theme**: tokens live in `src/theme/tokens.ts` and follow the system light/dark setting.

## B.S. calendar data

B.S. month lengths can't be calculated. The Nepal Panchang Nirnayak Samiti publishes them each year, and every converter library ships a table of them. We use `nepali-date-converter`. Of six libraries compared, it was the only well-maintained one that matched the official 2082 and 2083 calendars and agreed with the majority in every month from 2000 to 2090. The old `bikram-sambat-js` was a day off for Kartik–Magh 2083.

Each year, once the next year's official calendar is out:

1. Run `npm outdated nepali-date-converter`. If there's an update, install it with `npx expo install nepali-date-converter`.
2. Add the new year's month starts to the "official calendar" test in `src/utils/__tests__/bsDate.test.ts`, then run `npm test`.
3. If the library is still wrong, add the year to `OFFICIAL_YEARS` in `src/utils/bsDate.ts` (Baisakh 1 in A.D. plus the 12 month lengths).
4. Ship the fix to installed apps with `eas update`. It's a JS-only change, so no store release is needed.

## Design ("Candy Pop")

The UI follows the Design A handoff (`BUILD_SPEC.md` + `reference/*.dc.html`).
Every colour, radius, shadow and font lives in `src/theme/tokens.ts`; screens never
hard-code hex values. The light palette is the handoff exactly; the dark palette
(Profile → Dark mode: Match phone / Light / Dark) keeps the same accents on ink surfaces.

- Screens: `app/welcome`, `app/(tabs)/{index,activity,insights,budgets}`, `app/voice`,
  `app/confirm` (review + edit with `?id=`), `app/add`, `app/profile`, `app/categories`, `app/backup`.
- Shared pieces: `src/components/ui.tsx` (buttons, toggle, rows, chips, sheets, progress),
  `BottomNav` (raised mic button), `Icon` (the handoff's SVG paths), `Txt` (fonts).
- Voice parsing: `src/voice/numbers.ts` (spoken numbers, lakh/hajar/sau, Devanagari digits)
  and `src/voice/parse.ts` (`parseUtterance`, confidence, highlight spans). Tests in
  `src/voice/__tests__`.
- Speech needs a development build (`npx expo run:android` / `eas build --profile development`);
  in Expo Go the Voice screen falls back to typing the same sentence.
- Local notifications (8 PM daily reminder, budget alerts at 90 % / 100 %) use
  `expo-notifications`, also a native module.

## Google Drive backup (optional)

Automatic daily backup to a private app folder in the user's Google Drive (`drive.appdata` scope: the app can only see its own backups). Requires a development/production build, not Expo Go.

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project, enable the **Google Drive API**, and set up the OAuth consent screen with the scope `https://www.googleapis.com/auth/drive.appdata`.
2. Create OAuth client IDs:
   - **Android**: package `com.expensetracker.app` + the SHA-1 of every signing key (`eas credentials`, plus the Play Console *App signing* key). No code change needed.
   - **iOS**: bundle ID `com.expensetracker.app`.
   - **Web** (optional, only for server-side access).
3. Copy `.env.example` to `.env.local` and set `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` (and optionally `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`). For EAS builds, add the same values as EAS environment variables.
4. Rebuild: `eas build --profile development` (or `npx expo run:android`).

Without the iOS client ID the iOS build still works; the Drive section just says it isn't set up.
