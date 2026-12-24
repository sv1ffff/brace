# Contributing to Brace

Thanks for wanting to improve it.

## Workflow

1. Fork the repository.
2. Branch with a short name: `fix/diff-arrays`, `feat/json-pointer-output`.
3. Keep the change focused, one idea per pull request.
4. Run it locally and try the change on a document that has nested objects, arrays and a type change.
5. Open a pull request against `main`. `main` is protected: it takes pull requests, not direct pushes, and needs a passing build.

## What fits

- Parser position fixes: better line/column for the errors browsers word differently.
- Diff fixes: arrays, type changes, the 400-change cap, path formatting.
- Accessibility: keyboard order, labels, focus states.
- Arabic and English copy fixes.

## What does not fit

- Sending the document anywhere: no upload, no analytics, no "validate on the server".
- Changing the stack (Next.js, React, TypeScript, Cloudflare Pages, D1) or the design system.
- Renaming the project or moving the domain.

## Code

- TypeScript, strict. Everything that touches JSON lives in `src/json.ts` and is a pure function.
- `check()` returns either the parsed value or an issue with `line`, `column` and `position`; nothing else may parse JSON.
- The diff walks both trees together and must stay readable for a path like `$.items[3].tags[0]`.
- Interface strings go into the dictionary in `src/i18n.ts`.
