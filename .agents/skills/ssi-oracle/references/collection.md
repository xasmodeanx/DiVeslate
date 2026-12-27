# Prepare a reviewed teaching collection

Use Linux, Python 3.12 or newer and Node 22 or newer. PDF processing also needs the system Poppler utilities, util-linux and bubblewrap with working unprivileged namespaces. The application runs these converters without network access. Use a supported text export when a PDF is encrypted or the isolated converter is unavailable. Never bypass a protection or extract an app cache.

1. Use `~/.local/share/diveslate` or the absolute owner folder chosen with `--home`. Use owner directories with mode 0700 and ordinary files with mode 0600 outside repositories. No links. Create `sources/` below that folder. Keep originals elsewhere too.
2. List the programs the instructor can teach. Account for each applicable standard, current change notice, student publication, instructor publication, PEG, instructor training document and other relevant reference. Record unavailable items explicitly. Confirm the exact permissions and date for checking them again. Do not include passwords, participant records or exam keys. Use a separate review for classroom display.
3. Place reviewed files directly inside `sources/`. UTF-8 Markdown, text and HTML, normal PDF exports, Word .docx and PowerPoint .pptx are supported for text retrieval. HTML processing reads document text without loading links. Office processing reads body text or slide text in the declared order. It ignores speaker notes. PDF page numbers count physical pages from one. Blank or illustration-only pages remain gaps. Formatting, diagrams, revisions, symbols, footnotes and hidden content can be lost in extraction. Check the original before relying on a table or diagram.
4. For each approved file, use `fingerprint filename` to compute the SHA-256 and record the permission basis for that exact edition. Create `sources/sources.json` as a complete inventory using the following **fictional** structure. Set dates to the actual review dates, supply the real digest and remove the example records.

```json
{
  "format": "diveslate-sources-1",
  "reviewed": "2026-12-01",
  "reviewBy": "2027-01-01",
  "scopeChecked": false,
  "programs": ["Practice course", "ITC"],
  "sources": [
    {
      "id": "practice-handbook",
      "program": "Practice course",
      "kind": "student",
      "title": "Practice handbook",
      "edition": "Example edition",
      "state": "current",
      "file": "practice.md",
      "sha256": "replace with the verified 64 lowercase hex digits",
      "permission": "Instructor-created exercise approved for this use",
      "uses": ["copy", "index", "codex"]
    },
    {
      "id": "itc-visuals",
      "program": "ITC",
      "kind": "peg",
      "title": "Example lesson",
      "edition": "Unverified",
      "state": "pending"
    }
  ]
}
```

Use stable, distinct lower-case identifiers starting with a letter, then letters, numbers or hyphens. Kinds are `standards`, `bulletin`, `instructor`, `student`, `peg`, `itc` and `other`. A `pending`, `missing`, `restricted` or `superseded` entry contains only the six descriptive keys. A `current` entry needs explicit `copy` authorization plus the rights specific to the intended task. Only `copy`, `index` and `codex` together admit text to search. A separate `display` use is required for preparing a class deck. Keep `scopeChecked` false until the full applicable program and material list has been checked. A declaration cannot grant a right.

5. Run `ingest` once. Verify the result with `status` and targeted `search` and `read` checks. Rebuild with the entire updated inventory after an edition or permission change. Index generation is atomic and repeatable. It never downloads anything. Missing, changed, expired or failed updates block old evidence at lookup. Correct the inventory and retry instead of editing the index. Review at or before `reviewBy` and whenever a source changes. The checks use the host calendar date.
6. Keep the owner-only `inputs/library.json.gz` private. It is compressed plaintext. Rebuild each encrypted offline workspace to apply changes. Replace or remove stale copies, including transferred devices, backups and formerly permitted originals as the terms require. Offline copies cannot learn of remote revocation. An absent scope, unresolved conflict or incomplete page cannot establish a training rule.

For a scratch rehearsal, point every command to the same temporary, private folder using `--home`. Use only original examples. Remove them after the test. Never mix examples into an instructor's real collection.

The current index uses `diveslate-library-2`. Rebuild a prior index from your authorized originals. Status and search omit names, identifiers and editions for excluded sources. Programs without searchable material contribute a count. Read the private inventory yourself to assess exclusions. Do not ask Codex to open that inventory, a restricted source or an unapproved export. A gap can change the answer.
