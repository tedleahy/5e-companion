# Character sheet contract

Rails and the app are both tested against these files.

- `alarra.json`, `brenna.json`, `thorn.json` and `vesper.json` are golden responses of
  `GET /api/v1/characters/:id`, typed in [character-sheet.ts](../../frontend/src/api/character-sheet.ts).
- `catalog/conditions.json` is the fixed list of conditions, in the order the app shows them.
- `writes/` has examples of every change to a sheet, typed in
  [character-sheet-writes.ts](../../frontend/src/api/character-sheet-writes.ts). The types say what each
  field means and allows.

## Requests

All under `/api/v1/characters/:id`, with a JSON body that includes `lock_version`.

| Request                        | Body             | Examples                 |
| ------------------------------ | ---------------- | ------------------------ |
| `PATCH notes`                  | `NotesWrite`     | `writes/notes.json`      |
| `PATCH resources/:resource_id` | `ResourceWrite`  | `writes/resources.json`  |
| `POST money`                   | `MoneyWrite`     | `writes/money.json`      |
| `POST hit_points`              | `HitPointsWrite` | `writes/hit-points.json` |
| `PATCH status`                 | `StatusWrite`    | `writes/status.json`     |
| `POST rest/preview`            | `RestWrite`      | `writes/rest.json`       |
| `POST rest`                    | `RestWrite`      | `writes/rest.json`       |

A saved change answers 200 with the whole sheet, the same shape as the `GET`. The sheet is as that change left it,
so it never has another request's later change in it. A preview answers 200 with a
`RestPreview` and saves nothing.

The field that names a change is `kind`, never `action`, because Rails puts the controller's action in
`params[:action]`.

## Versions

- The sheet's `lock_version` goes up by exactly one for each request that changes anything, whether that's the
  character, a row it owns or several of both.
- A request that changes nothing, such as setting a count to what it already is, answers 200 with the version
  as it was.
- A refused request changes nothing, the version included.

## Refusals

Checked in this order. The first that applies is the answer, as `{ "error": { "code": … } }`.

| Status | Code            | When                                                                              |
| ------ | --------------- | --------------------------------------------------------------------------------- |
| 401    | `unauthorized`  | No valid token.                                                                   |
| 404    | `not_found`     | The character is missing or someone else's. The two look the same.                |
| 422    | `invalid_input` | The body is malformed: a missing version, an unknown `kind`, damage of 0.         |
| 409    | `stale_version` | The sheet has a newer version. Fetch it before offering another try.              |
| 404    | `not_found`     | The resource in the path isn't on this sheet.                                     |
| 422    | `invalid_input` | This sheet doesn't allow it: overspending, an effect that has ended, a long rest at 0. |

An amount of 0 is malformed for money, damage and healing. For `set_temporary` it clears the temporary hit
points.

Text that isn't valid Unicode is refused in one of two ways, and the app shouldn't send it. The first half of an emoji,
as the JSON escape `"\ud83d"`, is a malformed body and gets the 422 above, "That change couldn't be read. Reload the sheet
and try again." The second half on its own, such as `"\udc09"`, and bytes that aren't UTF-8 get Rails' own 400, before any
of these checks.

A 422 also has a `message`, one sentence the app can show the player. A 401 has one for developers.

## Reading an example

Each file is a list of these:

- `name`: what the example shows.
- `sheet`: the golden sheet it starts from.
- `given`: changes to that sheet before the request, often none.
- `request`: the method, path and body, with the golden sheets' readable ids.
- `response`: the `status`, then either `changes` and `version_delta` for a saved change, or the `body` of a
  refusal. The full reply to a saved change is the starting sheet with `changes` made and `version_delta` added
  to its `lock_version`.
- `preview`, in `writes/rest.json` only: what `rest/preview` answers to the same body. Null when it's refused the
  same way as the rest.

`given` and `changes` name only what differs. An object changes the fields it names. For a list, an object
changes the rows with those ids (or names, for spells, which have no id), and null removes a row. Anything else
replaces what was there.

`loadWriteExamples` in the app's tests and `SheetExamples` in Rails' tests do this work. The Rails one also puts
a seeded character in the starting state and swaps the readable ids for real ones. `assert_write_examples` in
`backend/test/support/write_assertions.rb` then sends each request and checks the reply and a fresh `GET`. It sends an
example with a `preview` to `rest/preview` first, and checks that nothing was saved.
