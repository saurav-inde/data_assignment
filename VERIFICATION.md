# Verification

Reviewed December 4, 2026 (Asia/Calcutta).

- `npm test`: 15 passing tests covering normalization, weighted metrics, conflicts, missing baselines, dynamic services/regions, HTTP errors, presentation states, and escaping untrusted service names.
- `node --check public/app.js`: passed.
- `npm run build`: passed. The generated Worker page and filtered API also passed direct request checks.
- Local HTTP checks returned 200 and the expected search investigation signal.
- Extracted the source ZIP into a separate directory and ran `npm start` on a temporary port with no dependency installation. The page returned 200 and the search API returned the expected investigation. The test server was stopped afterward.
- No runtime or development dependencies were added. Prettier was run once as a pinned external formatting tool; it is not required to run, build, or test the app.
- Removed unused styles, obsolete click handlers, unused arguments, and repeated comparison-coverage checks. Current UI and data rules are preserved.

## Limits and release status

Presentation tests run in Node with a small document stub; they do not replace real browser testing. Browser automation is disabled in Work settings, so mobile layout, keyboard navigation, and actual download behavior remain manual release checks. User screenshots informed the visual revisions.

Source is public at https://github.com/saurav-inde/data_assignment and deployed on Vercel at https://service-pulse-kappa.vercel.app (December 4, 2026). Live checks: the page, `app.js` and `style.css` return 200; `/api/dashboard` returns 200 with the Oct 24–30 default and the search investigation; an invalid date and an unknown service return 400; POST returns 405; unknown paths return 404. In the deployed page, changing the service and period filters updated the view and URL with no console errors.

“Working normal” means the error-rate deterioration rule did not trigger with a complete baseline; it does not establish live health or an SLO pass. The label was retained as requested.

No production load test or one-hour completion claim is made.
