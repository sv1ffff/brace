# Brace

JSON, formatted and checked, with the error position a JSON parser actually gives you and a structural diff between two documents.

Live: https://brace.saiff.cyou

## What it does

- **Format** pastes any JSON and gets it back with 2 spaces, 4 spaces, tabs, or minified; a toggle sorts keys at every level, arrays keep their order.
- **Validate** shows the real line and column of the failure, not a spinner: the parser message is read for a position (or a line/column pair) and the other coordinate is computed from the text, so `{"a":1,}` says `line 1, column 8`.
- Stats on the output: bytes, keys, arrays, leaf values.
- **Compare** two documents and get the differences by path: `$.plan` changed, `$.user.email` added, `$.user.roles[1]` removed, `$.user.active` type changed. Arrays are compared by index, objects by key, and the walk stops at 400 changes.
- **Save** a document or a comparison to Cloudflare D1 and get a share code: `/d/<code>` renders the formatted document, `/c/<code>` renders the diff.
- English and Arabic with full RTL. JSON itself stays `dir="ltr"` because JSON is always LTR; only the interface flips.

## Data

Two tables in Cloudflare D1, created on first request:

```
documents(id, owner, share_code UNIQUE, title, json, bytes, created_at)
comparisons(id, owner, share_code UNIQUE, title, left_id -> documents.id,
            right_id -> documents.id, change_count, created_at)
```

Saving a comparison writes both sides into `documents` and one row into `comparisons` that points at them, so a shared diff is always reproducible from the two documents it was made from. Deleting a comparison deletes its two documents with it.

`owner` is a device key in `localStorage`: saved work comes back on the same browser without an account.

API (edge routes): `GET/POST /api/documents`, `DELETE /api/documents/:id`, `GET/POST /api/comparisons`, `DELETE /api/comparisons/:id`.

## Design plan

- **Type**: Instrument Serif for the wordmark and page titles, IBM Plex Mono for every character of JSON and every label, IBM Plex Sans Arabic for Arabic. A tool for looking at punctuation should not be set in a friendly sans.
- **Palette**: warm grey desk `#F1F0EC`, surface `#FBFAF7`, ink `#17191C`, cobalt `#1F3BE0` for what is selected and for type changes, brick `#B3382A` for what is wrong or removed, green `#1C6B45` for what is valid or added. Dark mode is graphite, not black.
- **Order**: mode first (Format / Compare), then the controls that change the output, then the documents, then the result, then the saved list. The result sits directly under the two documents it came from.
- **The moment**: the diff rows. Each one is a path, the old value in grey and the new one in green, so you read the change without diffing the text yourself.

## Stack

Next.js (App Router) + React + TypeScript, built for Cloudflare Pages with `@cloudflare/next-on-pages`, Cloudflare D1 for storage, Tailwind CSS v4. No paid services, no accounts, no trackers; the JSON never leaves the browser unless you save it.

## Run it locally

```bash
npm install
npm run dev
```

The D1 binding for local work:

```toml
[[d1_databases]]
binding = "DB"
database_name = "brace"
database_id = "<your-id>"
```

Build and deploy:

```bash
npm run pages:build
npx wrangler pages deploy .vercel/output/static --project-name=brace
```

## Contributing

Pull requests only; `main` is protected. See `CONTRIBUTING.md`.

## License

MIT, copyright Saif Fikry. See `LICENSE`.
