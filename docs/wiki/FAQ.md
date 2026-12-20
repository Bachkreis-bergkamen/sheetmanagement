# FAQ

**Does it really cost nothing?**
Yes, for an orchestra-sized group. It runs on Cloudflare's free Workers plan (with free KV, D1 and Durable Objects) and Google's free APIs. No domain needed: it runs on `*.workers.dev`.

**Do we have to move our music out of Google Drive?**
No. The app reads Drive and Calendar; they stay usable on their own. Everything else can be downloaded as one file (**Einstellungen → Daten → Alles herunterladen**), so if you stop using the app, nothing is lost.

**How do members sign in?**
With Google, or, if an admin connected Gmail, with a sign-in link by email. Who may sign in and what they may do is kept in "Mitglieder", edited on `/admin`.

**Who can see what?**
Rights per member are set on `/admin` (e.g. `mitglieder.verwalten` for organisers). Members see the library, dates and their own data; organisers can edit programmes, attendance and more.

**Can we use it in English?**
Yes: `APP_LANGUAGE=en` when building. Choose before the first deploy; see [[Configuration]].

**Our parts are named differently.**
The naming rules (separator, status words, the score prefix) and instrument spellings are in the preset; see [[Configuration]].

**Something says "not connected".**
Open `/einstellungen/status`: it checks each connection and says what's missing.

**Where's the data stored?**
Your music and dates stay in your Google account. Programmes, concerts, members and the rest are in the app's database (Cloudflare D1, can be kept in the EU), with an optional weekly copy in Drive, plus a cache.

**Something else?**
[Open an issue](https://github.com/Bachkreis-bergkamen/sheetmanagement/issues/new/choose).
