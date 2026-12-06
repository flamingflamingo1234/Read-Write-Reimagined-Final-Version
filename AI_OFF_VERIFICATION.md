# Version 1.2.2 — AI-off cohort verification

## Result

The distributed extension hides and disables AI. The shared backend configuration remains disabled. No live OpenAI request was made, and no key or connection token was distributed.

## Verified

- Real Chromium/CDP cohort journey: 24 checks passed. The launcher exposed exactly Read Aloud, Voice to Text, Typing Notes, and Vocabulary Search. No AI or duplicate legacy AI tools appeared in the categories.
- Notes worked beside the page, survived switches across standard tools, saved, and recovered after reload.
- Direct connection settings showed a disabled notice; its form was hidden, inert, and not focusable.
- Forged `AI_ASSIST`, `AI_REPORT`, and `OPEN_AI_CONNECTION` messages from an extension page were rejected before network calls, credential storage reads, or tab creation.
- Separate **temporary fixture-enabled** copy: seven checks passed. All four AI actions, the adult-only warning, connection control, and preserved original passage remained available. Viewing the workspace made no network requests. Source feature configuration remained false.
- `pnpm test:extension` passed in the tester's run, including local writing/dictionary, default-off blocking, transport consent/error, real Chrome lifecycle, keyboard/mouse, mask/notebook, and enabled AI workspace fixture checks.
- Backend tests passed: missing/false gates block OpenAI, all four actions work against explicit provider fixtures, old tokens are rejected, disabled pairing emits no token, and turning off the backend blocks an already paired client.
- Backend type checking passed after rebuilding shared library declarations.
- Restarted development backend returned HTTP 503 for both AI endpoints with the disabled response, before provider access. No request body appeared in workflow logs.
- The extension source had no `.env`, key files, private-key markers, or OpenAI key literals detected by the targeted checks. Backend credentials remain in server-side secret configuration.

## Boundaries

Tests of successful AI output use explicit provider fixtures. They do not establish live API account eligibility, age verification, provider retention arrangements, or legal compliance.

Read Aloud and Voice to Text opened during the cohort browser journey, but actual audio output and microphone transcription were not reverified in this pass. Vocabulary Search opened; live provider availability was not tested. Standard-tool regression tests use their documented fixtures.

This code does not itself verify identity/age. Keep live AI off until an appropriate adult completes the account/provider/privacy/testing review and independently verifies every private adult invitee. An under-18 AI version is outside this initial test and needs a separate review.

See `AI_TESTING_CONFIGURATION.md` for the exact flags, disable procedure, later private-adult setup, and remaining operator responsibilities.
