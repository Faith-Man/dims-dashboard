# TASK-0076 — rich-format regression repair (TEST ONLY)

This isolated candidate has two parts:

- `yaratheke/live-library.js`: change Scripture blockquotes and tagged Scripture
  callouts (including exported Word HTML and printing) from cream/gold to a
  proposed Rich Rose Pink palette: accent #C74778, fill #FFF1F6, text #55152D.
  Non-Scripture categories remain untouched. Numeric values require owner
  confirmation against the approved named swatch.
- `enterprise/google-apps-script/TeachingRichFormatting.gs`: semantic
  Markdown-to-native-Docs plan, table insertion, in-cell and paragraph links,
  exact UTF-16 link ranges, rose paragraph decoration, native bullets, retained
  non-Scripture v3.1 palette, and a structural read-back guard. The existing
  legacy Scripture italic/gold text marker stays intact pending reverse engine
  migration. Proposed rose uses background and left border.

## Test instructions

From the repository root:

```sh
node tests/task-0076-formatting.test.mjs
npm install --no-save marked
node tests/task-0076-reader.test.mjs
```

A private fixture may be passed as the third argument with the module or Reader
path as the second. Never put private manuscripts, canonical Drive IDs or
credentials in this repository.

The renderer was exercised against two actual disposable Google Docs through
the native Docs API, using the same request generation and verification code.
The full private manuscript test verified every native table, every cell,
every original hyperlink occurrence and Scripture paragraph. A second
read-back verified native list paragraphs and additional non-Scripture callouts.
Synthetic automated regression tests verified that changed link destinations,
table-cell loss, changed rose style and changed text are rejected; the verified
no-op returns the exact original Markdown, not a lossy reconstructed version.

## Integration gates — do not merge/deploy yet

1. Recover and back up the **current live** Apps Script source. The checked-in
   worker is older than the archived v3.1 renderer. Do not replace that live
   file wholesale, and do not push a stale multi-file Apps Script project.
2. Integrate the rich path into the actual forward worker and actual
   `TeachingTwoWaySyncExtension.gs` together, under an isolated test-only
   configuration. The supplied test runner only accepts an explicitly named,
   empty TEST ONLY document; it performs no Supabase writes or enrollment.
3. Before writing live artifacts, preserve the existing single-writer guard,
   concurrent revision checks, quota controls, existing document ID/parents,
   asset registry and existing trigger. The final live implementation must
   safely stage/validate the rich rendering before writing the governed Doc.
4. Validate *both directions* on a disposable enrolled teaching in a test
   environment. The current reverse helper deliberately permits only an exact
   canonical no-op and holds mismatches; it does not automatically import
   edited rich documents. A production reverse-sync serializer must preserve
   native cells, link targets, emphasis, and quote/callout semantics, or hold
   changed rich Docs for governed review. Never advance the baseline or stamp
   `verified` on text-only equivalence. Real scheduled queue/watcher integration
   and an isolated edit/conflict/no-op test are required.
5. Confirm the exact Rich Rose Pink RGB values. Verify mobile Reader and Word
   export on test preview. Local Chromium binary was unavailable; the offline
   Reader test checks actual Markdown transform and CSS, not a live browser
   render or DOMPurify runtime.
6. Production promotion and resync of canonical documents require separate
   authorization, and fresh count/hash/read-back evidence.

No production deployment, data edit, trigger installation, or canonical
teaching overwrite is authorized by this branch.
