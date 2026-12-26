# Lab authoring guide

A lab is one plain-JSON `LabSpec` in its unit's module, `web/lib/curriculum/units/unit-0N.ts`.
No functions, no component changes. The types are in `web/lib/engine/types.ts`; copy the closest existing lab.

## Add a lab

1. Add the spec to that module's `labs`. `order` runs 1, 2, 3… and the unit's last lab is its
   `boss`, so a new lab usually goes before the boss.
2. Add at least one reference fix to `web/tests/lab-solutions.mjs`.
3. From `web/`:

```bash
npm run export:curriculum
```

This rewrites `backend/src/curriculum.json` and `web/lib/curriculum/catalog.generated.ts`, the
listing the app uses so that no page has to load every lab.

```bash
npm run test:labs && npm run lint && npm run build
```

4. Play it at `/lab/<slug>`. Redeploy the backend (`backend/README.md`) so the API knows the id
   and its XP; until then `PUT /progress/<slug>` returns 404.

A new unit also needs an entry in `units.ts` (`track` is `embedded`, `iot` or `firmware-rf`), a
line in `load-lab.ts` and one in `all-labs.ts`.

## Fields

| Field | Notes |
| --- | --- |
| `slug` | URL and progress key. Never rename a published one. |
| `tags` | Protocols and hardware, such as `UART`, `MQTT` or `OTA`, for search and filters. |
| `xp` | Existing labs use 100 (intro), 150 (core), 250 (boss). Ranks are in `progression.ts`. |
| `brief` | `context`, `attack`, `defense`, and the node to inspect first. |
| `nodes`, `edges` | Topology. `kind`: `arduino`, `raspberry-pi`, `mac-mini`, `router`, `host`, `service`, `logic-probe`. Start vulnerable things as `status: "vulnerable"`. Space nodes about 420px apart. |
| `hardening` | Ids that turn green when a patch passes. |
| `actions` | Buttons that print telemetry. `lines` before the patch, `patchedLines` after. |
| `challenge` | `format` is `flag` (`FLAG{...}`) or `pin`. Answers are unique across labs. |
| `patch` | `file`, `language` (`c`, `python`, `conf`), `starter`, `rules`, `success`. |
| `coach` | Exactly three strings. |
| `debrief` | `summary`, `realWorld`, `cwe`. Check the CWE id on cwe.mitre.org. |

### Actions

A line is `[direction, text, severity?]`: direction `TX`, `RX` or `SYS`; severity `info`, `warn`,
`alert` or `secure`. Hex bytes are generated from the text. `capture` stores a value (such as a
recorded frame) that a later action inserts with `{key}`; give that action `needs`. `traffic`
lists wires that animate while it runs.

The answer must appear in some action's output before the patch and in none after it.

### Verifier rules

Patch checks read the text of the code. Nothing is compiled or run. Comments are removed first.

| `kind` | Passes when |
| --- | --- |
| `require` / `forbid` | any pattern matches / none does. `scope: "code"` blanks string literals. `roots` ignores functions that nothing reachable from those names mentions. |
| `no-leak` | no secret reaches `ports`, directly or through copies. Hashing, masking and XOR count as protection; `strict` also refuses other raw variables. |
| `directive` | every active `key value` line has an allowed value and at least one is unconditional. |
| `fresh-value` | a counter or nonce matching `names` is stored and compared (`allowMac` also accepts a MAC). |
| `gate` | every place the `action` happens is guarded by one of `facts` (a comparison, or `call(x):true`) or by a `fresh` value. State kept in a non-`static` local does not count. |
| `any` | at least one child rule passes. |

Write rules for the security property, not for your solution:

- Accept every safe fix (removing the output, a fixed marker, a one-way digest).
- Reject fixes that only look safe: commenting the line out elsewhere, renaming, a static token.
- `label` reads as good news; `fail` says what is wrong without giving the line to type.

Add both kinds of attempt to `tests/audit.test.mjs` when you write a new rule shape.

Keep patterns linear: the verifier runs on every deploy, and nested or overlapping repeats such as `[ \t]+[^\n]*` inside a `*` can freeze the tab. `npm run test:labs` times every rule on awkward input.

## Coach tiers

The coach teaches; it never hands over the answer.

| Tier | XP cost | Content |
| --- | --- | --- |
| 1 Mental model | 0% | A guiding question or analogy. |
| 2 Observation nudge | 10% | Where to look, without naming the fix. |
| 3 Structural pattern | 25% | The defensive design in plain English or pseudocode. |

No literal flags or PINs, no line numbers, no code that can be pasted into the editor.
