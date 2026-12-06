# Native speech and live dictionary verification

## Result: basic speech success reported by the user; detailed checks remain

### User-reported local test

After receiving the version 1.2.0 download, the user reported: “Voice to text
works aswell as read aloud”. This confirms user-observed basic dictation and
Read Aloud success, separately from the hosted-browser results below.

The agent did not directly observe that local session. The user has not yet
provided browser/OS/device details, prompt choices, recognized text, or results
for cursor placement, contenteditable, fallback, pause/resume, Stop ending capture,
and restart. Do not interpret this broad confirmation as a pass for those
individual checks or a measured transcription-accuracy result.

### Agent-observed hosted test

On 2026-11-13, the unpacked extension was exercised in headed **Chromium
155.0.8059.79 on Linux**, using its native speech APIs and actual English
dictionary requests. This is Chromium, not a consumer Google Chrome installation
with a confirmed working speech service.

**Do not treat this report or a successful diagnostic exit as proof of real
transcription, physical microphone shutdown, or audible playback.** Those
acceptance checks require a compatible desktop Chrome installation with a real
microphone and working speakers/headphones.

No shipped code, speech APIs, provider replies, or microphone permissions were
replaced for the native diagnostic. Its tool activation used scripted DOM clicks
with a DevTools user-gesture flag, not physical toolbar clicks. Extra localhost
host access and `tabs` permission existed only in the disposable test copy.

## Native observations

| Check | Observed outcome | What this establishes |
| --- | --- | --- |
| Browser environment | Secure localhost document; native `webkitSpeechRecognition` constructor and `speechSynthesis` exposed | API presence only; not a functioning speech service |
| Audio hardware | No `/dev/snd`; PulseAudio had only the `null` sink and `null.monitor` source; browser enumeration exposed only an audio output, no `audioinput` | No physical microphone or audible output available to this session |
| Microphone permission | Initial Permissions API state was `prompt`; `getUserMedia({audio:true})` rejected with `NotFoundError: Requested device not found` | The browser could not open an input device; no allow/deny prompt was successfully exercised |
| Native dictation startup | Extension displayed “Microphone permission was denied. Allow microphone access in Chrome site settings, then try again.” immediately and after six seconds | Native recognition reached the extension's error handling; not evidence that a person denied a prompt |
| Native restart | Same error on another start attempt | Failure was reported again, not successful recognition recovery |
| Stop after failed startup | Stop was disabled; the textarea stayed `before after` after a 2.5-second wait | No active microphone session existed. This does **not** verify Stop releasing a real capture device |
| Native Read Aloud | No voices; `speaking:false`, `paused:false`; extension displayed “The browser could not finish reading this text.” | Native playback was unavailable; no audible speech was verified |
| Live English dictionary | `library` returned “Definition found for library.”, `/ˈlaɪbɹi/`, noun definitions, and Free Dictionary API / Wiktionary attribution in the floating panel | Actual extension worker fetch, parsing, and rendering worked with the live provider on this date |

The recognition error alone cannot distinguish missing/unsupported vendor speech
service configuration, browser policy, or device/permission restrictions.
Network reachability of the dictionary does not establish reachability of the
browser vendor's speech service.

## Controlled-event checks, kept separate

`tests/floating-workspaces.test.cjs` uses explicit speech and dictionary fixtures
inside a real unpacked-extension browser session. It checks:

- Final transcript insertion at the retained textarea cursor.
- Best-effort insertion at, and continued insertion after, a retained ordinary
  contenteditable range.
- Editable transcript fallback when a password field is selected, without
  writing into the password field.
- Pause/resume/stop/restart UI and state transitions.
- Late final-result events while paused or stopped do not change the page field,
  contenteditable text, or fallback transcript.
- Permission-denied feedback from a controlled recognition error.

These establish extension insertion/state behavior, not real recognition
accuracy, browser permission prompts, or actual cessation of microphone capture.

`pnpm test:extension` passed after these additional checks were added. This
included the controlled-event workspace checks, the unpacked Chromium lifecycle
checks, and the existing headed OS-level toolbar mouse checks. The separate
native diagnostic completed with the blocked speech outcomes listed above and
the successful live dictionary result; those outcomes are not fixture results.

## Reproduce the native diagnostic

From the workspace root, with a display and Chromium available:

```sh
node read-write-extension/tests/live-speech-probe.cjs
```

Optional `CHROMIUM_PATH` selects a compatible extension-capable browser.
`RW_PROBE_OUTPUT` selects the output directory (default:
`generated-artifacts/live-speech`). The probe writes a timestamped JSON report,
the final dictionary screenshot, and browser diagnostics there. That directory
is excluded from Git and deployment. A zero exit code means the **diagnostic
finished**, not that audio acceptance checks passed. Read its reported outcomes.
Browser settings, temporary extension permissions, and profile data are discarded.
The probe uses a short public sample sentence and the public word `library`;
it never sends notes or private page text.

Run offline regression tests separately with `pnpm test:extension`.

## Still required on a real Chrome/device session

Use `FLOATING_TOOLS_TESTING.md`, on a normal webpage, and record the Chrome/OS
versions, microphone, output device, and language. Use fresh test-site
permissions for each prompt decision; do not change unrelated site permissions.

1. **Allow:** select Voice to Text using a real click; accept the actual browser
   prompt. Speak a known sentence with the input cursor between `before ` and
   `after`; record the final recognized text and verify unrelated text remains.
2. **Contenteditable:** repeat in an ordinary editable element. Report customized
   editors that reject insertion, rather than assuming all editors work.
3. **Fallback:** start without an eligible field, speak, and verify the editable
   transcript receives the final text. Repeat with password/read-only/disabled
   fields and confirm they remain unchanged.
4. **Pause/resume:** pause while listening, speak a distinct phrase, resume, and
   speak another phrase. Only the intended resumed speech should be inserted.
5. **Stop and restart:** stop during active capture; verify the browser's capture
   indicator clears. Speak another distinct phrase, wait for any pending
   results, and verify nothing changes. Restart and confirm a new session works.
   Also stop while microphone startup is pending.
6. **Deny:** reset only the test site's permission, deny its real prompt, and
   confirm helpful feedback, no insertion, and no continuing capture. Allow in
   site settings and verify a new start recovers.
7. **Audible Read Aloud:** listen to the sample; check pause/resume/stop/restart,
   voice and speed changes, and chooser independence. Hearing the audio is
   required; native events alone do not meet this check.

The user's confirmation covers basic use, not every check above. Detailed
real-device acceptance remains incomplete until the remaining outcomes are
recorded.
