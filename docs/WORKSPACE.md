# Your private DiveSlate workspace

The dashboard and every file served by GitHub Pages are public. To work with a personal log, class assignment, roster, recording, PEG or reference, open your own **DiveSlate.html** from your device. Choose its matching **DiveSlate.key**. On a smaller screen use **More** to find the rest of the workspace. **Lock or close every private tab before handing over the device.** A lock or a new class snapshot also requests a lock in other reachable tabs. Some browsers isolate local files. A message cannot lock a different browser profile or a copy on another device.

**Never select a key or upload personal material on a website.** The public examples use invented data. A local copy needs to come from a trusted build. A replacement HTML file could run different code. Keep the file, key, phone and backups under your control. Anyone with both files can read the workspace.

## Local prerequisites

- Prepare the files on Linux with Python 3.12 or newer, the Python `cryptography` package and Node 22 or newer. Keep the Python package in the system interpreter or the active virtual environment. The commands use isolated Python mode.
- For PDF conversion install Poppler command-line tools, bubblewrap and `prlimit`. Check that this account can run an unprivileged isolated process. Static PowerPoint presentation also requires LibreOffice Impress and the fonts used by the deck. When conversion fails, check the dependencies and original export. Keep the isolation in place.
- For viewing use a current browser with local-file support, secure Web Crypto, gzip decompression and a file picker. Three-dimensional scenes require WebGL. A messenger preview, a sync provider’s embedded browser or a restricted content viewer may block offline files.
- Run these examples from the project root. No documents, recordings, screenshots, indexes, class exports, session cookies or credentials belong in this repository. Keep private folders outside every Git checkout, downloaded source archive, exported site and web server directory. The importer checks for Git and common project markers. It cannot detect every shared directory. Private inputs on Linux must have owner-only permissions. Reject links or shared copies.

Use a local filesystem with Linux `renameat2` and `RENAME_NOREPLACE` support. A first save needs an atomic rename that leaves an existing file alone. After an interrupted save, rerun the same command with the same inputs. If a file still fails its integrity or ownership checks, preserve it and the corresponding key until you have a verified replacement.

For a fresh installation, create the local directories once.

```sh
umask 077
install -d -m 700 "$HOME/.local/share/diveslate"
install -d -m 700 "$HOME/.local/share/diveslate/inputs"
install -d -m 700 "$HOME/.local/share/diveslate/sources"
```

### Make or refresh a copy

First prepare at least one input using the sections below. When the data changes, run the packager again. An existing key is reused and an unchanged copy is verified. If the key or validation fails, preserve the working copy and its matching key. Resolve the failed input before retrying.

```sh
python3 -IB tools/workspace.py
```

Open `~/Documents/DiveSlate/DiveSlate.html` and choose `~/Documents/DiveSlate/DiveSlate.key`. When transferring a file, move the key separately. An operating system lock and device encryption are important because the default folder holds both. Retain a secure backup of the authorized originals. The key cannot be recovered from the protected file.

For a **separate** phone copy, choose only the sections you need. For example, prepare replay and schedule without teaching material.

```sh
python3 -IB tools/workspace.py --phone --only history schedule
```

Enter a long unique passphrase at the terminal prompt. Use a single line of 16 to 1,024 Unicode code points. Keep it in your own password manager. Transfer `DiveSlate-Phone.html` privately and open the local file in a trusted browser. The phone edition uses the passphrase instead of a key file. The ordinary and phone copies have independent lifetimes. Check the reported sections. Missing source files are skipped. An explicit `--only` replaces the content of that edition, so choose a different owner-only `--output` folder for multiple variants.

All inputs and temporary working exports are sensitive, including compressed data. The generated editions use authenticated encryption. Locking clears the active view and its working data. An idle workspace locks after 15 minutes. Downloads, screen recordings, copied cues and other files on the device have their own lifetimes. Replace or remove old copies when access changes. Offline files cannot learn about a revocation or a new booking.

## Shearwater log

The [importer](../tools/dive_import.py) reads the portable-v1 recovery layout. Select the root containing `index.csv`, per-dive sample files and `archive/Dive-History.zip`. A normal individual CSV or an unverified dive computer database needs a different reader.

```sh
python3 -IB tools/dive_import.py "/absolute/path/to/portable-export"
python3 -IB tools/workspace.py
```

The importer reconciles the recovery entries, raw records and samples and reports aggregate counts. In **Dive replay**, choose a dive and a channel. Rotate the plot, drag the time control or inspect the exact sample. The axes describe measurements. They cannot show where the diver swam without a recorded position. The first recorded sample defines time zero. Recorded clocks may differ and the computer’s duration can differ from the sample span. Missing channels remain unavailable. Treat undecoded device values as raw codes.

## Teaching references and SSI Oracle

Sign-in and classroom viewing rights alone do not settle whether a file may be copied, indexed, processed with Codex or displayed to a class. Establish each permission for the **specific edition and use**, including any current notices or supplemental material. Keep a reference to the decision privately. Use only normal authorized exports. Leave unclear material pending. Never copy protected storage, tokens or a password into a file for this workflow.

The project includes a standalone `ssi-oracle` skill in `.agents/skills/ssi-oracle`. Open the project in Codex, or install the reviewed copy for use outside the project.

```sh
python3 -IB tools/install_skill.py
```

An existing different skill is preserved. Review its local changes and version before replacing it. Reopen Codex if it has already loaded its skill list.

1. Follow `.agents/skills/ssi-oracle/references/collection.md` in the project. The inventory lives at `~/.local/share/diveslate/sources/sources.json`. Include the programs you actually teach, including ITC if applicable, with the required student, instructor, presentation, bulletin, standards and other material. Mark missing, pending, superseded or restricted coverage.
2. Put only copy-permitted originals beside the inventory. Use plain filenames. Keep `sources.json` and each local file readable only by you. Bind review dates, edition, exact hash and allowed uses. A file approved only for display is excluded from Codex search.
3. For lookup, allow `copy`, `index` and `codex` only when permitted. The importer reads searchable PDF pages, DOCX body text, PPTX slide text, HTML, Markdown and plain text. A picture, spoken instruction or visual-only page cannot be verified by matching text. Confirm gaps against the original.
4. Refresh the complete collection, check the summary and create an updated workspace. Rebuild from authorized sources after any permission, edition or inventory change.

```sh
python3 -IB .agents/skills/ssi-oracle/scripts/oracle.py ingest
python3 -IB .agents/skills/ssi-oracle/scripts/oracle.py status
python3 -IB tools/workspace.py
```

Use a private Codex session with permission to process the materials. For example, ask “Use $ssi-oracle to check the applicable prerequisites for this workshop. Cite the exact current passages and list anything you could not verify.” The skill checks the revision, compares supporting passages, cites their locations and verifies that the original files still match. Unverified scope, conflicting evidence and missing material can prevent an answer. Check the actual governing text before relying on it. A search match or an old answer cannot establish a current training standard.

## Teach a lesson

Use `copy` and `display` for an authorized teaching deck. A searchable source still needs separate display permission. Prepare a static PDF or PPTX and review the page images before class. Notes, animations and linked media do not become presentation content. A restricted or active deck can fail conversion. Use an approved static export if one is available.

```sh
python3 -IB tools/decks.py
python3 -IB tools/workspace.py
```

In **Teach a lesson**, choose the deck, starting slide and experiment for each teaching point. Use **Open classroom tab** while your screen is private. This locks the owner view. Share only the classroom tab. Step forward or back with the buttons, arrow keys or a swipe. Open the illustration or experiment and return to the same slide. Pause the class view when interrupted. Stop screen sharing before ending the presentation or unlocking the workspace.

For a video lesson, select a local recording you are authorized to show in full. Confirm all recognizable participants, audio, metadata and other details are cleared before you show it. The classroom receives the whole selected file. Cue times do not trim it. Preview the exact file on the intended device because playable codecs vary. Add a question and experiment at a teaching moment. Optional `.diveslate-cues` files contain plaintext questions, timestamps and file fingerprints. Keep them private. Choose the matching recording again to restore the cues.

## Class schedule

Check assignments separately from enrollment. **Role unclear** includes conflicting roles as well as missing assignments. Open the card’s evidence to see both accounts. A conflicting course may still appear under each reported role, with the disagreement visible.

Only include booking labels when one calendar assignment lists you to teach or assist, the exact course and staffing agree, the provider permits roster access and neither source marks the session canceled. Omit labels for a declined invitation, an unknown calendar role, a participant or a disputed match. A provider assignment alone can identify a role without granting roster visibility. Use an empty label list in those cases. A newer snapshot will never remove another device’s old copy. Retire obsolete copies privately.

The agenda is a **dated snapshot**. The default app makes no background account requests. Open the current roster with your authorized account for a same-day check. An invitation, teaching assignment, booking and decision to run a class are different facts.

For an authorized refresh, ask Codex in a private session to check your own upcoming assignments and participation against Google Calendar or the shared schedule and the instructor portal. Check the full date range, Mountain time, role, staff listing and course identity. Restrict roster access to an allowed assignment. Leave unverified matches unknown, including staff differences. Do not copy credentials, whole email threads, registration links, student contact details or raw calendar descriptions. Minimize booking labels. Record the source time and any canceled or uncertain status. Count booked seats separately from visible names.

The [snapshot reader](../web/core/classes.js) defines the allowed fields. Its `sample()` returns an invented example. Use an owner-only JSON file containing the complete replacement and fresh observation time. An event carries the course type, part, local start and end with the actual UTC offset, role, RSVP, event state and source. Match the provider course by identity, date range and first meeting time. Use a stable local `courseRef` on both records when the type and time are ambiguous. Withhold roster fields for denied, mismatched, canceled or uncertain entries. Explicit empty enrollment is zero. A missing observation stays unknown.

```sh
python3 -IB tools/classes.py --replace-from "/absolute/private/path/to/checked-snapshot.json"
python3 -IB tools/classes.py
python3 -IB tools/workspace.py
```

The first command replaces a checked snapshot. The second only verifies the current one. A stale or conflicting replacement is refused. Check the observation date in **Class schedule**, including after moving the phone copy. Do not project this view.
