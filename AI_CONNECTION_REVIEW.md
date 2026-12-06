# AI connection investigation

> Historical investigation. The current initial live-test scope is **adults 18+ only**, with AI **hidden and disabled by default**. `AI_TESTING_CONFIGURATION.md` supersedes the earlier teen audience and `AI_STUDENT_SAFETY_APPROVED` enablement discussion below. No live test is authorized until independent operator/provider/privacy review is completed.

## Findings

This review sent **no student text and no generation request** to OpenAI.
No provider, model, age restriction, API key, or existing privacy promise was
changed.

| Question | Finding |
| --- | --- |
| Is an API integration configured? | Yes, server-side OpenAI transport exists. The extension separately requires an HTTPS backend address, optional host permission, and an expiring connection token. None is bundled in a new installation. The user's local Chrome connection settings cannot be inspected from this workspace. |
| Expected provider and model | Direct OpenAI API; `gpt-5.4-mini` for responses and `omni-moderation-latest` for input/output screening. These were preserved. |
| Does the endpoint exist? | `POST /api/ai/assist` is implemented. The running development backend returned 200 at `/api/healthz`, and the AI endpoint returned the expected 401 for a request with no token. The proxied development routes returned the same outcomes. This does not establish a published backend address. |
| Is the API key missing or invalid? | Workspace Secrets reported both `OPENAI_API_KEY` and `SESSION_SECRET` present. A server-side SDK metadata lookup for `gpt-5.4-mini` succeeded using the configured credential, without printing it. This establishes accepted authentication and model visibility, not generation quota, billing readiness, or all model permissions. |
| Are server errors blocking the connection? | The inspected workflow logs showed a successful build/start, not a crash. Root-path 404 responses were for `/`, which is not an implemented API route; `/api/healthz` returned 200. Missing/invalid/expired extension tokens correctly return 401. |
| Why can the extension say it is not connected? | A backend API key does not populate the separate Chrome endpoint/token settings. The token is session-only and must be re-entered after Chrome exits. The message alone cannot establish whether a specific local installation has missing pairing, an expired token, or another connection problem. |

No secret or connection token is included in the extension package or this report.
The metadata check did not change credentials or call moderation/generation.

## Student-safety review and unresolved readiness

The intended audience is over 13 and includes teenagers. OpenAI's official
[under-18 API guidance](https://developers.openai.com/api/docs/guides/safety-checks/under-18-api-guidance)
was reviewed. It calls for compliance with applicable child-protection/privacy
law and reasonable age-appropriate disclosures, filtering, monitoring/reporting,
and age assurance where required or appropriate. It states that personal data
of children under 13 **or the applicable age of digital consent** must not be
processed without first implementing API zero data retention. Being over 13 does
not establish eligibility in every jurisdiction.

Existing technical protections include per-request exact-text confirmation,
no browser API key, input/output moderation, teen-focused system instructions,
text-free safety reporting, expiring tokens, request limits, `store:false`, and
no backend text/result storage or logging. `store:false` and application-side
non-storage are **not** proof of provider zero data retention.

The operator still needs to verify the intended users/jurisdictions, applicable
parent/school permissions and age-assurance process, provider account/data
controls where required, and an actual monitoring/escalation process. A reporting
button and text-free operational log alone are not proof of that process. This
review is not legal approval. The guide's recommendation to use the current
flagship models should also be considered by the operator; this investigation
did not silently change the configured model.

### Fail-closed readiness gate

The backend now refuses valid AI requests with a clear **503 temporarily
unavailable** response unless `AI_STUDENT_SAFETY_APPROVED` is exactly `true`.
The gate runs before constructing the OpenAI request, in addition to existing
token and per-request consent checks. The flag remains unset in this workspace.
No connection token was issued or installed during this review.

Only the responsible operator should enable that flag after verifying the above
requirements; setting it is an explicit attestation, not an automated compliance
check. The extension still needs a reachable HTTPS backend, its scoped connection
token, and the user's optional host permission. No deployment was performed.

The AI interface retains **Explain a Passage**, **Explain Vocabulary**,
**Simplify Text**, and **Summarize Text**, along with exact-text review and
confirmation. Missing pairing and server-readiness failures explain temporary
unavailability without inventing an AI result.

## Verification

- `pnpm test:extension` passed, including all four action labels and Back from
  every primary and enabled secondary floating-tool interface.
- `pnpm --filter @workspace/api-server run test:assistant` passed, including
  503 and **zero provider calls** when student-safety approval is absent.
  Generation/moderation success cases in this test use explicit provider
  fixtures, not live student text.
- `pnpm run typecheck:libs` and the API server typecheck passed. An initial
  standalone API typecheck found stale shared declarations; rebuilding the
  shared declarations resolved it without changing API contracts.
- The restarted development backend served health successfully and rejected an
  unauthenticated AI request with 401. No generation was used to test it.
