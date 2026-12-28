# Job card

One project in one file that the workstation and the CLAW design workshop both read and write.
The workstation keeps projects in one browser; a card is how a project leaves it, gets worked on, and comes back.

**Cards hold private project details. Never commit one here: this repo is public.** Test data uses made-up projects only.

## Using it

- **Send:** project page → Job card → Share, Copy or Save file. A typed message goes with it.
- **Open:** Projects → Open a job card (paste or file), or tap a link. You see what changes first; nothing is saved until you press the button.
- A link carries the whole card after the `#`, which browsers don't send to the web server. Anyone who has the link can read the card, and it stays in that browser's history.

## Format (`claw-job`, version 1)

| Field | What it holds | Who writes it |
|---|---|---|
| `cardId`, `savedAt`, `savedBy`, `appVersion` | This copy: a new id each time a card goes out | sender |
| `projectId`, `createdAt` | The project. The same id is the same project everywhere | first maker |
| `core` | `name`, `idea`, `architectureId`, `notes`, `shortlist`, `powerRails`, `decisions` (as in `projects.ts`) | both |
| `job.seen` | Ids of the cards this copy was sent as or built from (last 60) | both |
| `job.basedOn` | The last card received from the other side: `cardId`, `savedAt`, `core` | both |
| `job.messages` | `id`, `at`, `by` (`you` or `claude`), `text` (last 100) | both |
| `job.results` | The workshop's review: `title`, `verdict`, `reviewedAt`, `checks`, `parts`, `links` (https only) | workshop |
| `userParts` | Parts typed in from datasheets that this project uses | workstation |
| `requirements` | Edited requirement sets for this project's categories | workstation |

**Text form**, for chats and links: `claw-job.1.<crc32 of the JSON, hex>.<z or j>.<base64url>`, where `z` is raw deflate and `j` is plain.
The checksum catches a cut-off or altered copy. A card over 2 MB is refused.

## Merge rules

1. Find the newest card both copies have had: a side's `basedOn` counts only if the other side's `seen` lists it.
2. Each field (`name`, `notes.mcu`, `decisions.power-rail`…) is merged alone. Changed on one side: that side wins. Changed the same way on both: nothing to do.
3. Changed differently on both sides is a clash. The workstation asks, and keeps yours unless you pick the card's. The workshop takes Caleb's and reports what it replaced.
4. With no card in common, any difference is a clash, except where one side has nothing.
5. Shortlists merge entry by entry, and a chosen part always stays on its block's shortlist.
6. Messages are joined by id; the newer review wins; this device's requirement edits win.

`data/jobcard/cases.json` holds the merge cases. Vitest runs them here (`src/ui/__tests__/jobCard.test.ts`) and the workshop runs a copy
against its Python reader (`lib/jobcard.py`). Change the rules in both places, with a new case.
