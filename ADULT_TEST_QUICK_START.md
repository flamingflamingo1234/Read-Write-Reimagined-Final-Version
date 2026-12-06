# Archived instructions — private adult AI test v1.2.4

**STOP: superseded by v1.2.5.** The user requested AI removal. AI is now hidden and disabled, including development and production backend access. Do not use the historical enablement instructions below or redistribute the older AI-on ZIP. Use the current AI-off release and its README instead.

The operator confirmed the required adult-testing review is complete. This private release shows **five main tools**, including AI Assistant, and hides Reading, Writing, and Studying category sections.

The AI-off v1.2.3 cohort ZIP remains unchanged. The shared source feature configuration also stays off so a routine cohort package cannot silently become AI-enabled. This private adult release overrides only its own packaged feature settings.

## Install the private release

1. Do not distribute this ZIP to the cohort or under-18 users. Do not post it or connection tokens publicly.
2. Use a separate desktop Chrome testing profile. Extract the private adult-test ZIP and load its `read-write-extension` folder through `chrome://extensions` → Developer mode → Load unpacked. If replacing a previous test installation, update the existing installation folder, click Reload, and refresh every test webpage.
3. Open a normal webpage and use the popup to show the floating launcher. It should show Read Aloud, Voice to Text, Typing Notes, Vocabulary Search, and AI Assistant, with no category sections.

## Connect each independently verified adult

The development backend is enabled for reviewed adult testing. Production is explicitly disabled. Nothing has been published and no connection tokens are included in this ZIP.

1. The responsible operator must independently verify each invited tester is 18+ before issuing access. A checkbox is not verification; software flags and bearer tokens do not establish identity. Keep tokens private and do not share one token among testers.
2. Keep the API Server workflow running. Use this workspace’s **HTTPS development backend origin**, not `localhost`, not the Replit editor URL, and not a made-up published address. If a `DEVELOPMENT_BACKEND.txt` file accompanies this package, it contains that origin. This is a development service, not an always-on published service; project access restrictions still apply.
3. The operator runs this privately in the project Shell for each reviewed adult:

   ```sh
   AI_ASSISTANT_ENABLED=true AI_ADULT_TESTING_APPROVED=true \
     pnpm --filter @workspace/api-server exec node pair-assistant.mjs --reviewed-adult
   ```

   These two inline values are non-secret operator approval settings for this private command; they do not change production. The command reads `SESSION_SECRET` server-side and prints an individual seven-day connection token. **Do not paste the token into chat or a public document.** Never copy the OpenAI API key into the extension.
4. Open AI Assistant → Connection settings. Enter the HTTPS development backend origin and the individual connection token, then approve Chrome access only to that backend origin. The token remains in trusted extension session storage and must be re-entered after quitting Chrome.
5. Select or enter non-sensitive text. Choose Explain a Passage, Explain Vocabulary, Simplify Text, or Summarize Text. Review the exact text/action and confirm **Send to OpenAI** for each request. Opening a workspace or choosing an action alone does not send text.

Original text is preserved. Results can be wrong; moderation is not a safety guarantee. Provider usage is billed to the operator’s OpenAI account. Backend text storage/logging remains off, but provider/hosting policies and metadata still apply; this is not a provider Zero Data Retention guarantee.

## Important boundaries

- Only the private release has AI visible. Its packaged settings are `aiAssistantEnabled: true` and `secondaryCategoriesVisible: false`.
- Development backend approval settings are `true`; production settings remain `false`.
- Connection credentials are still required. API-key presence is not a live provider/billing verification. The release checks do not submit a live paid AI request.
- Keep AI available for this approved private adult test until the user requests its later removal. Do not reintroduce category sections.
- Future under-18 AI access requires a separate review and appropriate safeguards.

For shutdown, set both backend gates false, restart the backend, reload an AI-off extension build, and refresh all test tabs. Rotate `SESSION_SECRET` through secure settings if revoking outstanding tokens. Requests already sent cannot be recalled.
