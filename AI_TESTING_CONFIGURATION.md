# AI configuration: cohort build and private adult test

## Release distinction

**Current release: v1.2.5 — AI OFF at the user's request.** AI is hidden and disabled in the extension; development and production backend gates are both off. This supersedes the earlier v1.2.4 private adult AI-on release. Do not follow older instructions to enable AI unless the user explicitly requests it again. Existing connection tokens cannot bypass the disabled backend.

## Source/cohort state: OFF

Version 1.2.2 ships with **AI hidden and disabled**. Use this build with the TKS cohort to test Read Aloud, Voice to Text, Typing Notes, and Vocabulary Search. They do not depend on AI or an AI backend.

All four AI actions remain implemented: Explain a Passage, Explain Vocabulary, Simplify Text, and Summarize Text. Their existing controls, exact-text confirmation, original passage, result panels, and safety reporting remain available in an explicitly enabled development copy. They are not removed or replaced.

## The switches

| Setting | Location | Shared/cohort build |
| --- | --- | --- |
| `aiAssistantEnabled` | `scripts/feature-config.js` in the extension | `false` |
| `AI_ASSISTANT_ENABLED` | Backend environment | absent or `false` |
| `AI_ADULT_TESTING_APPROVED` | Backend environment | absent or `false` |

The backend requires **both** environment settings to be exactly the string `true`. Other values fail closed. The old `AI_STUDENT_SAFETY_APPROVED` setting no longer grants access. A valid API key, saved connection, legacy token, checkbox, or edited extension flag cannot bypass the backend gates.

The extension flag is an operator-controlled build setting, not a user preference. With it off, the launcher and dashboard do not offer AI, the direct connection page has no usable form, and background/transport guards reject AI actions and reports before reading connection credentials or making network requests. The backend also blocks AI routes before any OpenAI call. Changing the extension flag alone **does not** authorize live use.

## Keep AI disabled or turn it off again

1. Leave/set `aiAssistantEnabled: false` in `scripts/feature-config.js`.
2. Leave/set backend `AI_ASSISTANT_ENABLED=false` and `AI_ADULT_TESTING_APPROVED=false`.
3. Restart the backend after changing its environment. In desktop Chrome reload the unpacked extension at `chrome://extensions`, then refresh **every open webpage that had the toolbar** and any connection/dashboard tabs. Old content-script UI stays in a tab until that tab is refreshed.
4. If revoking test access, rotate the backend `SESSION_SECRET` through its secure secret settings and disconnect saved connections in the adult-test profile before replacing it. Never paste secrets or connection tokens into chat, issue reports, or distributable files.

Disabling prevents new requests. It cannot undo requests that have already reached a provider or remove an already displayed result from an old, unrefreshed tab.

## Before any live adult test

**Do not enable live AI yet.** Review the following with an appropriate adult responsible for the test:

- Current OpenAI API eligibility/terms and account ownership, authorized billing, applicable law, hosting arrangements, API retention/data controls, and privacy notice.
- Exactly who may test: adults aged **18 or older only**. Independently verify each invited person's adult eligibility through an appropriate operator-run process. Do not rely on an age checkbox, self-declared age, API key availability, or these configuration flags as verification.
- A private invitation/access process. No public signup, public connection tokens, public AI-enabled download, or distribution of the adult-test build to the cohort. Keep an external, access-controlled invitation/verification record as appropriate; do not put identity documents, birth dates, or other verification evidence into the extension or passage logs.
- Specific request consent, a no-personal-information test policy, minimum/non-sensitive test text, provider privacy/retention disclosures, cost limits, and the process for concerns, stopping the test and revoking access.
- Acknowledgement that moderation and reporting do not guarantee safe or correct responses, reports are not continuously monitored, and this is not an emergency service.

This software does **not** perform identity or age verification and does not certify legal compliance. Bearer connection tokens can be shared; they must be privately controlled and issued only after operator verification. If that cannot be enforced appropriately, keep the backend off. This implementation intentionally leaves live access disabled rather than claiming a checkbox solves the problem.

## Re-enable later, only after that review

1. Keep the cohort installation unchanged. Make a **separate local development/adult-test copy** of the extension and a separate Chrome profile. Set only that copy's `scripts/feature-config.js` to `aiAssistantEnabled: true`. Load it unpacked and refresh its test pages.
2. On a **separate private test backend**, configure its operator-owned OpenAI API key and `SESSION_SECRET` using secure secret settings, never source code or extension files.
3. Once the responsible adult has completed the review, set both backend settings to `true` and restart that private backend. Do not publish live access or silently enable the shared backend. The delivered shared configuration remains off.
4. After independently verifying **each** invited adult, the operator can privately issue an individual short-lived connection token:

   ```sh
   pnpm --filter @workspace/api-server exec node pair-assistant.mjs --reviewed-adult
   ```

   The command refuses to issue tokens unless both backend gates are enabled and the operator explicitly supplies `--reviewed-adult`. That flag attests to an **already completed** operator review; it is not age verification. There is no public token-issuance endpoint. Tokens expire after seven days and are restricted to the reviewed-adult test audience; older tokens are rejected.
5. In that adult-test copy's AI workspace choose Connection settings, enter the private backend HTTPS origin and the individual connection token, and allow only that backend's requested host access. **Never enter the OpenAI API key in the extension.**
6. Choose one of the four actions, review the exact text and action, and confirm each request separately. The backend only forwards that confirmed text and instruction, not the page URL or surrounding passage. Original text remains visible. No automatic requests occur on opening a workspace.

Backend keys remain server-side. The backend does not save/log passage or result text. Normal provider/hosting metadata and provider policies still apply; local no-storage behavior is **not** a provider Zero Data Retention agreement.

### Shared usage protection (does not enable AI)

The backend requires PostgreSQL (`DATABASE_URL`) with the schema from `lib/db`.
Apply development schema changes using `pnpm --filter @workspace/db run push`;
task merges also run that development setup. There is no runtime table creation.

- Each connection token is limited to 20 admitted requests in an hour; all
  server instances together are limited to 200 in a 24-hour window. Windows
  start with the first admitted request, not at calendar midnight.
- Admission atomically charges both quotas **before** any moderation or
  generation call. Failures, safety blocks, disconnects and timeouts are not
  refunded: a request may already have incurred a provider charge. These are
  conservative attempt counters, not OpenAI billing records or dollar caps.
- Only one request per token may run at a time across workers. Its 90-second
  lease outlasts the 45-second provider deadline and recovers automatically
  after a crash. A stale completion cannot unlock a newer request.
- Counters survive restarts. Database errors return 503 before contacting
  OpenAI; there is no in-memory fallback. If releasing a lease fails, it stays
  locked until expiry. Restoring the database must precede retrying.
- Storage contains only a one-way hash of the random token ID, counts, window
  timestamps and a random temporary lease ID. It never contains bearer tokens,
  credentials, passages, results, page URLs or IP addresses. Rows expire at the
  end of their active window/lease (at most 24 hours from admission), with
  cleanup on admission, server startup, and every minute while running.
  An offline server cleans up on its next startup; database backup retention
  is separate from this live-table expiry policy.
- Do not clear the usage table to resolve a connection problem: doing so resets
  the cost safeguards. Keep every worker on the same database and schema.

**Any future teen-facing AI version needs its own provider under-18/privacy/safeguards review and authorization design.** Do not repurpose the adult test or the existing under-18 cohort as live AI testers.

## Verification and safe development

- `node read-write-extension/tests/ai-disabled.test.js`: source build is off; forged background AI/settings messages make zero network or credential-storage calls; disabled pairing emits no token.
- `node read-write-extension/tests/assistant-client.test.js`: disabled transport sends nothing even with a saved endpoint/token; enabled test fixtures exercise consent and response errors.
- `pnpm --filter @workspace/api-server run test:assistant`: real local HTTP routes and **mock OpenAI** check disabled/missing gates, adult tokens, all four actions, consent, moderation, provider errors, privacy, and limits.
  Requires the development database schema above. Tests use disposable isolated
  PostgreSQL schemas, never the service's real usage counters. Includes actual
  child-process restarts and concurrent workers, atomic rollback, expiring
  crash locks, retention cleanup, and fail-closed storage errors.
- `pnpm test:extension`: standard-tool regressions plus AI interactions in a **temporary, test-only enabled copy** with explicit provider fixtures. This never enables the distributed source build or sends text to OpenAI.

Fixture tests are not live provider tests, real age verification, audible playback, or physical microphone evidence.
