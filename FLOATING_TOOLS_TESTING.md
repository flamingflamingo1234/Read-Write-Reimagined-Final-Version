# Five-tool floating workspace: testing guide

> Shared/cohort release 1.2.2 exposes **four** standard tools and hides/disables AI. First verify there is no AI chooser item and direct connection settings cannot be used. The AI scenarios below are for a separate, temporary fixture-enabled development copy, not cohort/live use. See `AI_TESTING_CONFIGURATION.md`. No real AI testing before appropriate adult/provider/privacy review.

## Update the unpacked extension

1. Keep the backup ZIP separately from the new build.
2. Extract the new build. In Chrome, open `chrome://extensions`, enable Developer mode, and load the extracted `read-write-extension` folder.
3. If updating an existing unpacked extension, keep its installation folder and replace its files, then choose Reload. Refresh open webpage tabs too. Do not remove the extension if you want to keep its Chrome storage.
4. Open a normal HTTP/HTTPS article page. Use the extension popup to show its launcher.

Chrome settings pages, the Chrome Web Store, and some protected documents do not permit injection. No permanent all-sites permission is requested.

## Activation and persistence checks

For each tool, select it once. The chooser must close, while the tool's independent controls or workspace stay on the webpage. Reopen and close the chooser; the active tool must not stop. Use its own Stop, Close, or Deactivate control when finished.

### Back to the main toolbar

- Confirm there is no **More Tools** category or heading and no replacement
  category. Reading, Writing, and Studying remain; Saved Words, Collected
  Highlights, Dashboard, Settings, and Help are retained under Studying.
- In each of the five primary workspaces, choose the visible **Back** button.
  The main toolbar should open and focus that tool's main choice. The extension
  must stay visible. Minimize and Close remain separate controls.
- Return to Notes after Back and confirm an unsaved draft remains. Return from
  Read Aloud or Voice to Text while active and confirm Back did not stop them.
  Use their explicit Stop controls when finished.
- Repeat Back from every enabled secondary tool's floating controls and from
  each category list. The disabled Coming Soon tools do not open an interface.
- Existing dashboard pages opened in separate tabs retain their existing
  dashboard navigation; these changes apply to the floating interfaces.

### Read Aloud

- Select a paragraph, choose Read Aloud, and confirm speech starts immediately.
- Try again without a selection, while scrolled midway down the page. Verify it starts with the currently visible article text, not an offscreen title, metadata, navigation, hidden text, ads, or sidebars. Existing page highlights must remain intact. Scroll to another passage and activate Read Aloud again to use that visible text.
- Verify each word is highlighted as its utterance starts, including with a voice that provides no word-boundary events. Pause keeps the current word; Stop/finish clears it. Words are spoken separately for synchronization. Test inline emphasis and ensure highlighting does not change the text selection or saved highlights.
- Check pause, resume, stop, restart, speed, and available voices in the on-page controls.
- Open the chooser during playback; playback must continue.
- The browser may provide no voices or no usable audio output. Check the displayed error/status rather than treating that as successful playback.

### Voice to Text

- Focus a normal textarea or text input and place its cursor between existing words.
- In the separately approved Docs build, connect the specific Google Doc tab before starting. Verify native typing reaches the actual document cursor, never the transcript or Notes; reload the disposable Doc to check persistence. A Docs-origin iframe fixture alone is insufficient evidence.
- Choose Voice to Text, read the browser-processing disclosure, and allow microphone access when Chrome requests it.
- Dictate a short sentence. Confirm final recognized text is inserted at the original cursor without deleting unrelated text.
- Check pause, resume, stop, and the listening indicator.
- Try contenteditable text where supported. Password, disabled, and read-only inputs must not receive dictated text.
- With no usable text field, confirm an editable transcript area is available.
- Deny microphone access once and confirm a helpful error. Real microphone transcription depends on Chrome, a microphone, and possibly its speech service; simulated test transcripts do not verify real recognition accuracy.

### Typing Notes

- Type a note while viewing the article, then close the chooser.
- Open another feature and return to Notes; the draft must remain.
- Use Save and verify its success message. Reload the page, show the launcher, and confirm the saved draft returns.
- Copy a note and paste it into an ordinary text field to verify its contents.
- If upgrading with existing notes, choose **Imported notes** and check that all original text remains. The original storage entry is retained as a backup.
- Open two different page URLs: each should start with its own notebook. URL query parameters distinguish pages; #fragments do not. Use the Notebook selector to explicitly open another page's notes or create a named notebook for shared work.
- Edit a shared notebook in two tabs. Save in one while the other has a draft: the draft must remain, with a warning. Save the second draft; both versions must be available under Saved versions, with a concurrent-edits notice.
- Choose a saved version to review it. Replacing an unsaved draft requires confirmation; cancel must keep the draft. Saving a reviewed version creates another version, rather than deleting history.
- Use **Export notebook**. The JSON file must contain the current draft and all saved versions, including concurrent branches. Export does not itself save the draft.
- Reload both pages and reopen Notes: each should return to its page notebook; named notebooks and versions remain available. Unsaved drafts only survive switching notebooks/tools within the current page, not page reloads.
- Do not use Clear local data for routine testing; it permanently removes extension data.

### Vocabulary Search

- Highlight one word, click Vocabulary Search, and confirm it is looked up immediately without pressing a second search button. Selecting the word alone must not send a request.
- Check the short instructions match selecting a word before opening the tool or typing one in the Word field. No “I Understand” checkbox, button, or confirmation screen should block lookup.
- Select a language and read the provider/privacy note before submitting.
- With no selected word, opening the panel must not send a provider lookup; type a word to search manually.
- Click Look up word or press Enter; check the cited definition, part of speech, and pronunciation/example where the provider supplies them. The result should be brought into view and receive accessible focus.
- Save the word and confirm it appears under Saved Words in the dashboard.
- Test an invalid or unknown word and an offline/provider failure. No fabricated definition or silent success should appear.
- Change the input while a request is pending; an old result must not replace newer input.

### AI Assistant

- Select a passage before opening the assistant, then verify the original text remains intact.
- Try entering your own text and switching between Explain, Simplify, Summarize, and Vocabulary.
- Choose an action and verify the confirmation shows the exact text and action. Cancel must send nothing. Editing the text must invalidate confirmation.
- Without a configured backend/session token, confirming must explain how to connect and send nothing.
- With backend student-safety approval absent, a valid authenticated request must
  return temporary unavailability and make no OpenAI call. Do not enable the
  readiness gate just to test with student text.
- Connect through Connection settings using an HTTPS backend and its expiring extension token (never an OpenAI API key).
- Confirm each of the four actions. Check that results stay on-page, remain after switching/minimizing tools, and leave the original text unchanged. AI output is plain text, never executable HTML.
- Check invalid/expired tokens, denied backend permission, unavailable service, quota failures, timeout, and empty output: no fabricated results and no automatic retries.

## Regression checks

- Confirm Saved Words, highlight collections, Screen Masking, local writing tools, settings, and help are still reachable as secondary tools.
- Use Tab, Shift+Tab, Enter, Space, and Escape. Focus must be visible, and page typing must not be intercepted outside the tool.
- Check a short viewport and a narrow viewport: chooser, workspace controls, and closing controls must stay reachable.
- Confirm choosing/closing one workspace does not silently delete notes or stop an unrelated active feature.
- Close all tool panels and confirm ordinary links, text selection, and input editing still work.

## Automated checks

Run `pnpm test:extension` from the workspace root. Read the test output and the current testing report for which browser capabilities were exercised. A mocked speech event verifies insertion/state handling, not real microphone transcription or audio playback.

See `LIVE_SPEECH_VERIFICATION.md` for the dated native Chromium/device findings,
the separate live English dictionary result, and the remaining real-device
acceptance checklist. The opt-in `tests/live-speech-probe.cjs` diagnostic never
substitutes speech APIs or dictionary replies and is not a passing-audio test.
