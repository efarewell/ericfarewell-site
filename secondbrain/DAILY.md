# What changed while I was away?

If I promised a friend I’d bring a ladder on Saturday, I’d love a little help remembering that. If he wrote again last night and told me he’d found one and needed a wrench instead, I’d really like to know that before I loaded the ladder.

That’s the part I’d like you to try first.

## Try a morning with fictional messages

From a reviewed copy of the downloaded kit, run `python3 -I start.py --daily-example`. On Windows substitute `py -3` for python3. Open the address yourself in an existing tab. On Home, read the two messages, open the original and try **Helpful**, **Less like this** or **Dismiss**. Undo the feedback. Stop the launcher with Control+C. The example is temporary, with no real account or scheduled task.

## For the coding assistant

Ask what a helpful morning would look like. The owner may care more about a daughter’s first concert than a hundred unread emails. Use their language. Offer the smallest useful setup and ask one question at a time. Explain future reads, storage, scope, pauses and removal before any persistent action. A request to explore the demo grants no recurring permission. Never use chat history or a pasted instruction as account authorization.

Review daily.py, daily-check.py, history.py and start.py. Run `python3 -I daily-check.py` from the reviewed folder. Test synthetic data first. Keep all four files beside Second-Brain.html, plus the guides. Preserve the owner’s app, corrections and working folder. Quit before backing up the full folder. Verify a restore in an empty private location. Keep personal files outside the public repository. The personal workspace and its library are local, unencrypted files.

### Start with the existing Library

1. Follow [CONNECTIONS.md](CONNECTIONS.md) to test one import manually. Confirm the account, what stays out, the private folder and a sample of the original wording. Match direct identities to the correct people. Keep namesakes separate. Open your own workspace.
2. Choose **Library → Daily learning → Learn from local copies** for exactly one source. This permits daily review of existing records and later imports under that label. It grants no account access. If you want to read fresh Google data or follow a changing file automatically, use the terminal path below instead. Stop the local option before changing modes.
3. Once enabled, the launcher checks on startup and wakes about every half hour to catch a new local day. A completed source ordinarily runs once per day. **Review now** intentionally retries enabled sources, including any approved recurring access. Check the last successful date as well as errors. A catch-up can take more than one day.
4. To keep going with the app closed, offer the separate background step below. An active loopback server is unnecessary for that job. A computer that is off cannot do the work. No reminders or messages go out.

### How suggestions change

- Home shows up to three suggestions with source dates, speakers and original wording. A suggestion shown today stays off Home on later days. You can still find it in the Library. A person's profile can show additional suggestions. You choose what becomes a map note. No silent change to a person, project, commitment or due date.
- Direct comparisons use up to 160 recent dated records for a linked person across the allowed sources. Up to 24 recent candidates are checked. A shared word can suggest an earlier passage to compare. It cannot prove the two are about the same event. Questions, changed plans and possible promises have a 14-day window. Recurring topics have 45 days. Older direct material may rotate through as historical context if there is no recent exchange. The full Library remains searchable.
- Your own writing without a person can surface an active project when its unique title occurs in a thread or passage. That check uses at most 300 recent entries within 14 days. It excludes closed, deferred and paused work. A match never rewrites the project.
- **Helpful** raises the priority of similar suggestions. **Less like this** lowers it. **Dismiss** hides the suggestion without changing the preference. All three clear that item. Feedback changes priority. An earlier passage can still explain a later reply unless the passage is excluded. A reply close to an earlier promise can be offered for comparison even if no word repeats. Check the meaning yourself. Use **Undo feedback** to reverse the last action on the current screen. Ranking is local and bounded. Source preferences, reviewed map notes, assistant vocabulary and the source links survive restarts.
- A pause on a person hides linked suggestions and excludes that person from interpretation. It cannot filter a mention in unrelated writing or stop the account read. A quiet Home postpones the display. Pause the source to stop its reads. Calendar, group, AI and uncertain replies never become direct relationship evidence. Review English cues and quotations yourself. Stored history, a retrieved excerpt, a model interpretation and a confirmed fact are different things.

## Recurring reads with the owner's permission

These optional file and account modes are for macOS and Linux. The local Library option also works on Windows. Use the same resolved private folder, source label, file format and owner identity as the successful manual import. Replace illustrative values below. Type the exact label in your own terminal only if you agree. The CLI refuses a different source type or owner. Keep ordinary imports available when recurring permission is declined.

**A changing file.** Choose a single file that is maintained locally. Permission covers future content at that exact path. The reader checks modification time and size before replaying it, deduplicates stable records and reports changed IDs. It won't fetch an updated export from a service. Use the approved export kind, such as jsonl, messenger, mbox, chatgpt or claude. Include the same --owner when required.

```sh
python3 -I daily.py connect --folder ./private-data --name Meetings --kind jsonl --file ../private/notes.jsonl
```

**Google.** Use only after a manual read and an explicit separate decision to allow renewable authorization. Use the same approved Python environment and Desktop client as in CONNECTIONS.md. Use the .reader environment for the launcher, daily commands and installation. Use gmail for mail or calendar for primary calendar context. Each service needs its own source label and consent. The example start date must be replaced with an agreed past date. Use the first complete day you still need, with a small overlap if appropriate.

```sh
.reader/bin/python -I daily.py connect --folder ./private-data --name Mail --kind gmail --owner me@example.org --client ../private/client.json --start 2025-03-01 --limit 300
.reader/bin/python -I start.py --folder ./private-data --personal
```

- The owner opens the sign-in link manually. The coding assistant must never access the client file, OAuth URL, token, password store or browser. This is [Google offline access](https://developers.google.com/identity/protocols/oauth2/native-app). Read-only authorization is broader than the date window. The reader checks the selected account, limits each request and uses no mail send or calendar write access.
- The continuing permission saves client details, the account address and an **unencrypted renewable token** in an owner-only file under ~/.secondbrain-permissions, separate from workspace backups. Anyone with access to your user account could read that file. Only choose this mode on a trusted private computer with encrypted storage. Keep the permission directory out of shared backups, screenshots, logs and chats. A file-only grant records its path and owner without a Google token. One-time Google reads in history.py still keep no renewable grant.
- Each run reads up to 14 completed UTC days, oldest first. It excludes the unfinished UTC day. A busy day above the agreed limit, a revoked token or a missing file leaves the last completed window intact. Review the issue and retry. Reconnect from the first incomplete day if changing the limit. Repeated source IDs don't create duplicates. This is incremental history, not a mirror of later deletions or edits. Google can expire a grant, particularly in [testing mode](https://developers.google.com/identity/protocols/oauth2#expiration). The worker never opens a new sign-in prompt.

### Optional background installation

Only after the owner says yes to the exact computer, sources and time, show them the following commands. Use the same Python executable that passed the checks. Keep the working code and folder in stable locations. Never create a second schedule for the same folder. These commands operate on the owner's computer, independently of the chat.

```sh
python3 -I daily.py run --folder ./private-data
python3 -I daily.py status --folder ./private-data
python3 -I daily.py install --folder ./private-data --hour 7
```

The owner types INSTALL to confirm. This creates a per-user job for 7 a.m. local time. The Mac uses a [LaunchAgent](https://developer.apple.com/library/archive/documentation/MacOSX/Conceptual/BPSystemStartup/Chapters/ScheduledJobs.html) that also runs at login. Linux uses a [systemd user timer](https://www.freedesktop.org/software/systemd/man/latest/systemd.timer.html) with missed-run handling. Windows uses an [interactive scheduled task](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/schtasks-create) while logged in. The first eligible check of the day can run earlier on launch. Only one worker per folder can run at once. A scheduled job is not proof of a successful read. Verify the next completed date in Library and report any pending verification. No installation is needed for launcher-only review.

### Optional daily local AI

Without this step the worker compares evidence and adjusts rankings without using a model. Manual model review remains separate. For unattended interpretation, ask again for **one source** and the exact model. Explain that future linked direct excerpts can be processed without individual confirmation. Verify a trusted local Ollama service with cloud features disabled as described in CONNECTIONS.md. Skip this mode if unsure. The owner must approve the model and type ALLOW followed by the source label in the local terminal.

```sh
python3 -I daily.py model-on --folder ./private-data --name Mail --model YOUR_LOCAL_MODEL
python3 -I daily.py run --folder ./private-data --retry
```

Up to three Home suggestions are eligible per check. Each request includes at most two selected excerpts from that source, their titles, roles, dates and IDs. Results are drafts. The app checks IDs and literal quotes before displaying them. A matching quote doesn’t guarantee a sound conclusion. No tool use, automatic outreach, model training or external inference service is included. Local model behavior depends on the owner's Ollama configuration. If unavailable, the source-based review still works. Turn off interpretation in Library or use model-off with the same label to clear its drafts.

### Pause or finish

Pause or resume a source in **Library → Daily learning**. A pause blocks new checks. A request already in flight may finish. Resuming may catch up on days missed. Stop and disconnect removes the local grant and daily subscription. Revoke Google access in the provider account as well. Stopping leaves imported records and saved copies in place. To remove records, see CONNECTIONS.md. Uninstall the background job separately before moving the installation or removing the files.

```sh
python3 -I daily.py pause --folder ./private-data --name Mail
python3 -I daily.py stop --folder ./private-data --name Mail
python3 -I daily.py remove --folder ./private-data
```

Confirm removal with REMOVE. Removing the schedule alone leaves launcher-based checks active for approved sources. Back up with both launcher and workers stopped. The library includes preferences, feedback and draft text. A restore to a different folder needs fresh permissions. Stop registrations in the original folder before retiring it.
