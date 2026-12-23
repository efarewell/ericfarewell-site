# Paper Plane · Build your own second brain

I want to be able to close my computer, sit down with somebody I love and be there. I want to remember what they told me the last time we talked. I’d also love a little help remembering what I said I’d do.

I call mine Paper Plane. You get to name yours.

1. [Explore the map](https://ericfarewell.com/paper-plane/Paper-Plane.html#map). Find Jo Finch and see what you might ask her on your next walk. The demo resets on reload.
2. [Copy the prompt](https://ericfarewell.com/secondbrain#build) into a new chat. A coding assistant with internet access can get this whole folder itself.
3. If your assistant needs an attachment, give it the [full text](https://ericfarewell.com/paper-plane-full.txt) or the [ZIP](https://ericfarewell.com/paper-plane.zip). Keep your personal material out of this public folder.

## For the assistant

Start with [PROMPT.txt](PROMPT.txt). Read every file in this folder, including all 18 chapters in REFERENCE.md. Use BUILD.md as the working specification and ACCEPTANCE.md to test behavior. Old prompts inside exercises are examples. Work in the owner’s private workspace.

With Git and Python 3, use a clean staging directory and a fresh destination. Skip the clone if the complete kit is already attached.

    git clone --depth 1 --filter=blob:none --sparse https://github.com/efarewell/ericfarewell-site.git kit-source
    cd kit-source
    git sparse-checkout set paper-plane
    cd paper-plane

Inspect prepare.py before running it. Use python3 -I prepare.py to compare the eleven source files with manifest.json and split the guide into an ordered reading folder with a checklist. This checks consistency. Verify the source independently before trusting a download. Nothing is installed. The helper works offline and never reads the owner’s accounts. The complete text attachment contains the same source files, including the HTML and Python as text.

Start with [the runnable app and recovery instructions](START.md). Paper-Plane.html opens as a temporary preview. Run start.py locally with permission to keep changes in an unencrypted SQLite file. The app has no live accounts, background worker or private data. Keep personal files, credentials, real examples and generated indexes outside this repository.

## Updates

This folder is the public source for the kit. Bookmark [the tool](https://ericfarewell.com/secondbrain) for the current ZIP. Compare versions before adopting changes. Keep your edits, data, name, colors and privacy choices. Do not replace a working installation with the practice example.
