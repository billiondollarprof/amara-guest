# Third-party components

Every outside package or piece of code used by Amara Guest, with its
licence. Only permissive licences are allowed: MIT, Apache 2.0, BSD and
ISC. `scripts/check-licences.mjs` fails the build if another one appears.

| Package | Licence | Used for |
|---|---|---|
| next, react, react-dom | MIT | The screens |
| @supabase/supabase-js | MIT | Talking to the database |
| caniuse-lite (by Andrey Sitnik, data from caniuse.com) | CC-BY-4.0 | Browser support data read by Next.js at build time. Credit given here, as the licence asks. |

`npm run check:repo` lists every shipped package's licence and fails on any
not on the list.
