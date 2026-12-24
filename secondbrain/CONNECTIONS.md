# Give your assistant a memory

If a friend told me five years ago he wanted to build an airplane and he texted me last week that he’d finally started, I’d love to see those two conversations together. I’d probably have a few questions for him.

Try that with something you care about. Pick one person and one question. See if being able to go back and read their actual words changes what you want to ask.

## For the coding assistant

Build the connection with the owner, one source at a time. First learn what they want to call their assistant. Ask what would make tomorrow easier and what should stay out. Keep the app name separate from the assistant’s name. Show the owner a working example before asking for data. The downloadable launcher is required. The website, temporary preview and practice workspace can't read personal history.

Use a private local folder outside source control, synced folders and shared drives. Review history.py, history-check.py and start.py. Keep these beside Second-Brain.html. Python 3.9+ with SQLite FTS5 is required for history. With Python 3.9 or 3.10, use a supported environment for optional packages if needed. On Windows substitute py -3 for python3. Use a fresh working directory for this exercise. Never put a private path, token, sign-in link, OAuth file, source text or backup into a shared prompt or repo.

### A first try with one command

In a reviewed working copy run **python3 -I start.py --example**. The owner opens the address manually. On Home, open Library and choose Sky Reed. Two fictional sources are already linked. Ask “What did I agree to bring?” Compare the earlier offer of spruce and the later promise of clamps. Clear the words and choose Across the years to read both sides of the change. The example lives in a temporary folder and is discarded on normal shutdown. Keep real data out. Use Control+C to quit.

### Build a second example from files

1. Run `python3 -I history-check.py`. Optional `--large` creates 427,060 synthetic records in a temporary folder. Allow room for the index. The check exercises replay, date filters, sender separation, citations, account fixtures, rollback and the local server. It never signs in. If loopback is blocked, report that. Leave the owner's browser, passwords and Keychain alone.
2. In a new empty test folder create demo.jsonl with the following three lines. Save as UTF-8.

```json
{"id":"a","thread":"Wings","date":"2019-03-01","party":"sky@example.org","role":"direct","text":"Someday I want to build my own airplane."}
{"id":"b","thread":"Wings","date":"2025-08-02","party":"sky@example.org","role":"direct","text":"The airplane kit is here. We started the left wing."}
{"id":"c","thread":"Wings","date":"2025-08-03","party":"sky@example.org","role":"me","text":"I will bring the clamps on Saturday."}
```

3. From the working copy run the two commands below in order. Confirm the fictional source by typing Workshop. The owner opens the printed local address manually. No browser launches. Use this example folder only for practice.

```sh
python3 -I history.py jsonl --folder ./example-only --name Workshop --file demo.jsonl
python3 -I start.py --folder ./example-only --personal
```

4. Open **Library** and name the assistant. Add a fictional person with the world Flying. Open Library again. Explore Workshop and read the messages. Choose **Match a person**, then **Find identities** and verify the address before linking. Try **Across the years** and **Possible promises I wrote**. Read the original and keep a copy. Search for the person and open the same person on Map. Use **Explore past conversations** to return. Try a correction, remove an incorrect note, pause the person and check again.
5. Quit with Control+C. Reopen the same example folder and compare. Make a closed-folder backup, restore to another empty folder and compare the assistant name, people, history counts and exact text. For real use choose a different private folder. Never mix example and real records.

## Choose your first connection

Offer these paths in order of convenience. Keep the decision with the owner. Work with a small time window, review what arrived, then go back through the years. Write down the owner-approved source, date range, omissions, next window and last successful run privately. Ask again before expanding scope.

**Already connected to a coding assistant.** If the owner has an authorized Gmail, calendar, meeting transcript or other connector, explain which provider will process the request and whether this tool can write a local file. Get approval for a specific read and location. Use the provider's read-only search and fetch tools for that scope. Follow pagination. Keep stable source IDs and original text. Use the JSONL format above for each approved passage. Use context for uncertain speakers, group for group messages, calendar for plans, assistant for generated words, me for owner-authored passages and direct only for verified individual replies. Set party to the other person's stable source identity for either direction. Use an empty party when unknown. Never invent records, consent or integrations. No tool access means no account read. Offer an export instead.

**An existing export.** Have the owner select a file locally. For example, from the working copy replace the illustrative paths and labels below. Use only the one command they chose. Remind them that this copies text into unencrypted local SQLite storage.

```sh
python3 -I history.py chatgpt --name Chats --file conversations.json --folder ./private-data
python3 -I history.py claude --name Projects --file conversations.json --folder ./private-data
python3 -I history.py messenger --name Messages --file message_1.json --owner "My exact display name" --folder ./private-data
python3 -I history.py mbox --name Inbox --file saved.mbox --owner me@example.org --folder ./private-data
python3 -I history.py jsonl --name Meetings --file notes.jsonl --folder ./private-data
```

ChatGPT reads visible text on the active branch of a mapping export. Claude reads human and assistant text in chat_messages. Messenger reads a single thread file, with a thread identifier on direct matches. Repeat for each approved part using the same label and owner. Explicit group flags override participant count. Verify direct threads yourself. If you previously read Messenger with 2026-12-24.3, repeat each file with its original source label and owner so records with group flags lose direct attribution. Review any saved copies independently. Display names and addresses can be shared. Unsupported attachments, hidden branches and missing text aren't knowledge. Use one source label per account and format. JSON documents are loaded one at a time in memory. Use JSONL or MBOX for streaming large archives. Keep originals offline. If an export format differs, test an adapter on a small fictional example first.

### Read Gmail or Google Calendar

This path requires setup by the owner. Offer the existing-connector or file path first if they would prefer to avoid developer setup. Don't ask for their password or copy their credentials. They choose the account and run consent themselves.

1. Have the owner create their own Google Cloud project, enable Gmail API or Google Calendar API, configure the consent screen and allowed test users as applicable, and create a [Desktop app OAuth client](https://developers.google.com/identity/protocols/oauth2/native-app). Keep the downloaded client JSON in a private location outside this kit. Follow the organization's policies. If an account blocks access, stop there.
2. With approval install the optional dependency in a private environment. On Windows use the environment’s Scripts/python.exe instead of bin/python. Use only the reviewed connector for sign-in. The coding assistant may prepare the command, never complete consent or handle the returned secret.

```sh
python3 -m venv .reader
.reader/bin/python -I -m pip install "google-auth-oauthlib>=1.2.2,<2"
```

3. Choose one service and adjust the private folder, dates, address, label and client path. End date is exclusive. Dates use UTC. The limit stops an incomplete window from being saved. Start small.

```sh
.reader/bin/python -I history.py gmail --client ../private/client.json --owner me@example.org --name Mail --start 2025-03-01 --end 2025-03-08 --limit 200 --folder ./private-data
.reader/bin/python -I history.py calendar --client ../private/client.json --owner me@example.org --name Plans --start 2025-03-01 --end 2025-03-08 --limit 200 --folder ./private-data
```

4. Read the local confirmation. Type the source label exactly. Open the printed private Google consent URL yourself on the same computer. Select the expected account. The connector checks your mailbox address or primary calendar ID. OAuth uses a loopback callback. Only the owner should see that link. Close the consent tab after completion.
5. Review permissions. Gmail uses [gmail.readonly](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/list). It retrieves raw messages and indexes plain text, subject and limited identity details. Attachments aren't indexed. Calendar uses [calendar.events.readonly](https://developers.google.com/workspace/calendar/api/v3/reference/events/list) and [calendar.calendars.readonly](https://developers.google.com/workspace/calendar/api/v3/reference/calendars/get). It keeps event starts and titles from the primary calendar only. Events are context, never proof of attendance. Permissions are broader than the date range. The connector restricts each pull. No send, edit or delete operations on the provider.
6. Run `python3 -I start.py --folder ./private-data --personal` or reopen Library if the app is already running. Review the last completed batch. Retry a smaller window after a limit, timeout or consent failure. Reuse the same label and overlap a day when adding later windows. The one-time history.py reader stores no OAuth tokens on disk. Each manual pull requires authorization. Recurring access is a separate opt-in with different storage requirements in [DAILY.md](DAILY.md). Revoke access in your Google account when finished.

## What the assistant can learn

A local full-text index finds terms in original text and thread titles. Search a few words, then use dates, speakers, identities and sources to check the surrounding story. Plain terms must all match. Short English questions such as “What did I agree to bring?” can narrow the search to possible promises and show the words used. Review that filter. This is a limited language shortcut. In Assistant settings you can teach your own vocabulary. For example, enter “fasteners screws bolts” as a group. Searching any one now checks all three. Separate groups with a semicolon. These are your own search preferences. They never change the underlying text. Across the years picks the first and last dated matches per year, alternating recent and early years. Year counts refer to matching records. Repeated words describe just the current page. Possible promises looks for a few English phrases. Check quoted text, speaker, later changes and completion before adding a reminder. A record count never measures comprehension.

Let the owner decide what to keep. Each saved copy carries a source label and reference. Add the right project and kind. Update the person’s question, worlds and next steps with permission. Use **What happened next?** for changes. A correction takes priority over an older theory. Link another account's identity to the same person only after checking the actual passages. Keep unrelated namesakes separate. Don't turn suggested topics, invitations or model claims into obligations.

### Optional local interpretation

Search and the year view work with no model. For synthesis, first get approval for the specific model, hardware, local software and data handling. There is no bundled model. Only use a trusted local Ollama installation with an already installed local model. Have the owner [disable cloud features](https://docs.ollama.com/faq) with OLLAMA_NO_CLOUD=1 on the Ollama server, restart it and verify the setting. Skip this step if unsure. Loopback alone can't guarantee where another service sends data.

Launch with `python3 -I start.py --folder ./private-data --personal --local-model`. Save the exact local model name under Library → Assistant settings. Filter the history first. Choose **Review with my local model**. Check up to eight excerpts, the style preference and question before sending them to the [local chat endpoint](https://docs.ollama.com/api/chat). Try asking “What changed between the earliest and most recent notes? What should I verify before I ask about it?” Only owner and direct passages are eligible. The model gets no tools. Claims without a matching passage ID and literal supporting quote are dropped. A quote alone doesn't prove an interpretation. Read the original. No model response becomes a saved fact automatically. This is retrieval over selected text, with no model training.

## Correct, pause or remove

- A pause hides linked records in current views. Unlinked mentions, quoted text, other windows and backups may remain. Unlinking returns the identity to source search. Review saved copies separately. Exclude an individual record to remove it and ignore that ID on future pulls.
- Identical IDs and content replay safely. Changed IDs with the same text can still duplicate. With the same ID and changed content the saved original stays by default. Only after comparing a backup and obtaining approval, add --replace to update those originals. Provider deletions and cancellations do not propagate automatically.
- To remove a source locally, run `python3 -I history.py forget --folder ./private-data --name Mail` and confirm the label. This removes its library records, links and exclusions. It doesn't erase provider data, saved notes, backups or every trace on disk.
- Quit both launcher and importer before copying the entire private folder. Preserve history.sqlite and the workspace database together. Workspace JSON alone omits the library, assistant settings and identity links. Test recovery in an empty private folder. Never send these files to the public project.


## Keep your library up to date

Review [DAILY.md](DAILY.md) before approving any continuing permission. Manual model review and recurring local interpretation have separate controls. Stop daily access before moving the folder or forgetting a source. A pause on a person controls linked views. Pause the source to stop future account reads.
