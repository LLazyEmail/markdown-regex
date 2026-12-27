# Patterns reference

Code-verified reference for every regular expression and helper exported by
`markdown-regex` and its subpaths. Every source, flag list, capture group and
example below was checked against the implementation in `packages/core/src/`,
`packages/blocks/src/`, `packages/frontmatter/src/` and `packages/email/src/`.

`tests/exports-and-helpers.test.ts` keeps this page in sync with the code: it
fails if an exported `REGEXP_*` constant is missing here, if the documented
source or flags differ from the exported `RegExp`, or if the documented helper
exports drift from the public entry points.

This library is **not** a CommonMark parser. Patterns are intentionally simple
and have known edge cases, listed per pattern and collected under
[Known caveats](#known-caveats).

## Public entry points

| Import                       | Runtime exports                                                                                                                                                                                                                           |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `markdown-regex`             | 22 `REGEXP_*` constants, `extract`, `extractLinks`, `extractImages`, `extractHeaders`, factories `header`, `link`, `image`, `strong`, `italic`, `fencedCode`, `ulList`, `olList`, `isParsable` (types: `ExtractResult`, `ParsableResult`) |
| `markdown-regex/cleanup`     | `REGEXP_EMPTY_BLOCKQUOTE`, `REGEXP_EMPTY_UL`, `REGEXP_EMPTY_OL`                                                                                                                                                                           |
| `markdown-regex/frontmatter` | `parseFrontmatter` (type: `FrontmatterResult`)                                                                                                                                                                                            |
| `markdown-regex/blocks`      | `REGEXP_CUSTOM_BLOCK`, `extractCustomBlocks`, `registerBlockRule`, `clearBlockRules`, `listBlockRules` (types: `CustomBlock`, `BlockRule`)                                                                                                |
| `markdown-regex/email`       | `prepareForEmail`, `EMAIL_PACKAGE_VERSION`                                                                                                                                                                                                |

There is no default export. `NEWLINE` (`packages/core/src/utils.ts`) is an
internal helper and is **not** exported from any public entry point.

## Flags and `.lastIndex`

Every exported pattern has the global flag `g`, so the shared constant keeps
`.lastIndex` between `.exec()` / `.test()` calls. Either reset `.lastIndex`
before reuse, use `String.prototype.matchAll`, use the extract helpers, or use
a [factory](#regex-factories) to get a fresh instance.

| Flags | Patterns                                                                                                                                                                                                                                                                    |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `g`   | `REGEXP_BLOCKQUOTE`, `REGEXP_BR`, `REGEXP_CODE`, `REGEXP_DEL`, `REGEXP_EMPTY_BLOCKQUOTE`, `REGEXP_EMPTY_OL`, `REGEXP_EMPTY_UL`, `REGEXP_FENCED_CODE`, `REGEXP_IMAGE`, `REGEXP_INLINE_CODE`, `REGEXP_ITALIC`, `REGEXP_LINK`, `REGEXP_PARAGRAPH`, `REGEXP_Q`, `REGEXP_STRONG` |
| `gm`  | `REGEXP_HEADER`, `REGEXP_HR`, `REGEXP_OL_LIST`, `REGEXP_UL_LIST`, `REGEXP_CUSTOM_BLOCK`                                                                                                                                                                                     |
| `gim` | `REGEXP_H2`, `REGEXP_H3`                                                                                                                                                                                                                                                    |
| `gi`  | `REGEXP_HTML`                                                                                                                                                                                                                                                               |

Line-aware patterns accept `\n`, `\r\n` and (mostly) `\r` as line endings via
`(?:^|\r\n|\r|\n)` or the `m` flag. `REGEXP_FENCED_CODE` is the exception on
the closing side; see its caveats.

## Pattern summary

In the tables, `\|` is an escaped pipe inside the pattern source.

### Block patterns

| Name                  | Source                                                                    | Flags | Captures                                               |
| --------------------- | ------------------------------------------------------------------------- | ----- | ------------------------------------------------------ |
| `REGEXP_HEADER`       | `(^\|\r\n\|\r\|\n)(#{1,6})\s+(.*)`                                        | `gm`  | [1] start or line break, [2] `#` run, [3] heading text |
| `REGEXP_H2`           | `^##\s+(.*)$`                                                             | `gim` | [1] heading text                                       |
| `REGEXP_H3`           | `^###\s+(.*)$`                                                            | `gim` | [1] heading text                                       |
| `REGEXP_BLOCKQUOTE`   | `(?:\r\n\|\r\|\n)(?:>\|&gt;)(.*)`                                         | `g`   | [1] quoted text                                        |
| `REGEXP_HR`           | `^(-{5,}\|\*{5,}\|_{5,})\s*$`                                             | `gm`  | [1] rule characters                                    |
| `REGEXP_UL_LIST`      | `(?:^\|\r\n\|\r\|\n)(?:\s{4})?\*(.*)`                                     | `gm`  | [1] item text                                          |
| `REGEXP_OL_LIST`      | `(?:^\|\r\n\|\r\|\n)\d+\.(.*)`                                            | `gm`  | [1] item text                                          |
| `REGEXP_FENCED_CODE`  | ``(?:^\|\n)(`{3,}\|~{3,})([\w-]*)\r?\n([\s\S]*?)\r?\n\1(?=\n\|$)``        | `g`   | [1] fence run, [2] language, [3] body                  |
| `REGEXP_HTML`         | `<\/?[a-z][\w-]*(?:\s+[\w-]+(?:=(?:"[^"]*"\|'[^']*'\|[^\s>]+))?)*\s*\/?>` | `gi`  | none                                                   |
| `REGEXP_CUSTOM_BLOCK` | `^:::([A-Za-z][\w-]*)[ \t]*\r?\n([\s\S]*?)\r?\n:::[ \t]*$`                | `gm`  | [1] block name, [2] body                               |

### Inline patterns

| Name                 | Source                                  | Flags | Captures                                                                 |
| -------------------- | --------------------------------------- | ----- | ------------------------------------------------------------------------ |
| `REGEXP_LINK`        | `\[([^\[]*?)\]\(([^)]+?)\)`             | `g`   | [1] link text, [2] URL                                                   |
| `REGEXP_IMAGE`       | `!\[([^\[]*?)\]\(([^)]+?)\)`            | `g`   | [1] alt text, [2] URL                                                    |
| `REGEXP_STRONG`      | `\*\*(.+?)\*\*\|__(.+?)__`              | `g`   | [1] text inside `**`, [2] text inside `__` (the other is `undefined`)    |
| `REGEXP_ITALIC`      | `(^\|[\s>])(\*\|_)(.+?)\2([\s<]\|$)`    | `g`   | [1] leading context, [2] delimiter, [3] inner text, [4] trailing context |
| `REGEXP_DEL`         | `~~(.+?)~~`                             | `g`   | [1] inner text                                                           |
| `REGEXP_CODE`        | `` `(.+?)` ``                           | `g`   | [1] code text                                                            |
| `REGEXP_INLINE_CODE` | ``(?<!\\)(`+)([^`\n]+?)\1(?!`)``        | `g`   | [1] backtick run, [2] code text                                          |
| `REGEXP_Q`           | `:"(.*?)":`                             | `g`   | [1] quoted text                                                          |
| `REGEXP_PARAGRAPH`   | `(?:\r\n\|\r\|\n)(.+?)(?:\r\n\|\r\|\n)` | `g`   | [1] paragraph text                                                       |
| `REGEXP_BR`          | `(?:\r\n\|\r\|\n){2,}`                  | `g`   | none                                                                     |

### HTML cleanup patterns (`markdown-regex/cleanup`)

These match generated HTML, not Markdown syntax.

| Name                      | Source                       | Flags | Captures |
| ------------------------- | ---------------------------- | ----- | -------- |
| `REGEXP_EMPTY_BLOCKQUOTE` | `<\/blockquote><blockquote>` | `g`   | none     |
| `REGEXP_EMPTY_UL`         | `<\/ul>\s?<ul>`              | `g`   | none     |
| `REGEXP_EMPTY_OL`         | `<\/ol>\s?<ol>`              | `g`   | none     |

## Block patterns in detail

### `REGEXP_HEADER`

ATX headings with 1–6 `#` at the start of the document or right after a line
break, followed by at least one whitespace character.

- Match: `# Title` gives `[2] = "#"`, `[3] = "Title"`.
- Non-match: `#nospace` (no whitespace), `####### seven` (7 hashes),
  `  # indented` (leading spaces are not allowed).
- Caveats: `[3]` keeps trailing whitespace and closing hashes, so
  `## Sub ##` captures `Sub ##`. `extractHeaders` / `extract` trim the text
  but keep closing hashes. A tab after the hashes is accepted (`#\tx`).
  Setext headings (`Title` followed by `=====`) are not supported.

### `REGEXP_H2` and `REGEXP_H3`

Whole-line matches for exactly level 2 or level 3. Both are case-insensitive
(`i`), which has no effect on `#`.

- Match: `## Two`, `### Three`.
- Non-match: `##No`, `### Three` is not matched by `REGEXP_H2`, and
  `#### Four` is not matched by `REGEXP_H3` (the fourth `#` is not whitespace).
- Caveat: leading indentation is not allowed.

### `REGEXP_BLOCKQUOTE`

A blockquote line starting with `>` or the HTML entity `&gt;`.

- Match: `x\n> second` gives `[1] = " second"`.
- Caveats: the pattern **requires a preceding line break**, so a blockquote on
  the very first line of the document is not matched. The leading space after
  `>` is kept in `[1]`. Nested markers are kept (`\n>> deep` gives `"> deep"`).
  Each quoted line is a separate match.

### `REGEXP_HR`

A whole line of five or more identical `-`, `*` or `_`, optionally followed by
trailing whitespace.

- Match: `-----`, `*****`, `_____`, `------  `.
- Non-match: `---` (fewer than five), `- - - - -` and `* * * * *` (spaces
  between markers), `  -----` (indented).
- Caveat: `$` plus `\s*` can absorb the trailing newline, so
  `extract().horizontalRules` returns `"-----\n"` when the rule is followed by
  a newline that ends the document. A three-character `***` line is matched by
  `REGEXP_UL_LIST` instead (see below).

### `REGEXP_UL_LIST`

An unordered list item marked with `*`, optionally indented by exactly four
whitespace characters.

- Match: `* a` gives `[1] = " a"`; `\n    * indented` matches.
- Non-match: `- b`, `+ c` (only `*` is a marker), `  * two` (two-space indent).
- Caveats: there is no required space after `*`, so a line that starts with
  emphasis such as `*bold* text` or `**strong**` is reported as a list item,
  and `***` is reported as an item with text `**`. Item text keeps its leading
  space.

### `REGEXP_OL_LIST`

An ordered list item: digits, a dot, then the item text, at the start of the
document or after a line break.

- Match: `1. one`, `10. ten`, `1.a` (no space required).
- Non-match: `2) two` (only `.` is accepted), `  3. indented` (no indentation
  is allowed).

### `REGEXP_FENCED_CODE`

Fenced code blocks opened by three or more backticks or tildes at the start of
the document or after `\n`, closed by the same fence run (`\1`).

- Match: a backtick fence with language `js` gives `[1]` = three backticks, `[2] = "js"`,
  `[3] = "const a = 1;"`. A fence without a language gives `[2] = ""`.
- Non-match: an unclosed fence; a fence indented by spaces.
- Caveats:
  - The language is `[\w-]*`, so an info string with a space or braces
    (for example a `js {1}` info string or `~~~python title`) prevents the match.
  - On the current `main`, the closing lookahead is `(?=\n|$)`, so a closing
    fence followed by `\r\n` (Windows line endings) is not recognised. Open
    PR #483 changes this lookahead to `(?=\r?\n|\r|$)`; update this paragraph
    when that lands.
  - The body is lazy, but the closing fence must be the same run captured in
    `[1]`, so a four-backtick fence can contain a three-backtick line.

### `REGEXP_HTML`

Raw HTML tags: opening, closing and self-closing, with optional attributes
(double-quoted, single-quoted or unquoted values). Case-insensitive.

- Match: `<div class="a" hidden>`, `</div>`, `<br/>`, `<BR>`, `<custom-el>`.
- Non-match: comments `<!-- c -->`, `<!DOCTYPE html>`, processing
  instructions, and tag names starting with a digit.
- Caveat: there are no capture groups; use the whole match `m[0]`.

### `REGEXP_CUSTOM_BLOCK` (`markdown-regex/blocks`)

Flat `:::name` containers. The name must start with a letter and may contain
word characters and `-`. The closing `:::` must be on its own line.

- Match: `:::note\nhi\n:::` gives `[1] = "note"`, `[2] = "hi"`.
- Non-match: `:::note Title here` (text after the name), `:::1bad` (name must
  start with a letter), an unclosed block.
- Caveats: trailing spaces or tabs on the fence lines are allowed; CRLF line
  endings are supported. Because the body is lazy and ends at the first line
  that is exactly `:::`, a `:::` line inside the body closes the block, and
  an inner `:::b` opening line is kept as body text.

## Inline patterns in detail

### `REGEXP_LINK`

Inline links `[text](url)`.

- Match: `[a](b)` gives `[1] = "a"`, `[2] = "b"`; `[](empty)` is allowed.
- Non-match: reference-style links `[ref][1]`; `[a]()` (the URL must have at
  least one character).
- Caveats: image syntax `![img](u)` also matches `REGEXP_LINK` (the `!` is
  simply not part of the match), so filter images out when collecting links.
  A link title stays inside the URL (`[x](u "t")` gives `u "t"`). The URL ends
  at the first `)`, so URLs containing parentheses are cut short. Link text
  cannot contain `[`.

### `REGEXP_IMAGE`

Images `![alt](url)`. Empty alt text is valid.

- Match: `![alt](u)`, `![](empty)`.
- Caveats: same URL limitations as links (titles kept, parentheses cut off).

### `REGEXP_STRONG`

Bold text delimited by `**` or `__`.

- Match: `**b**` gives `[1] = "b"`; `__u__` gives `[2] = "u"`.
- Caveats: the content cannot span lines. `** **` matches with a single space
  as content. `extract()` reads `m[1] ?? m[2]`.

### `REGEXP_ITALIC`

Emphasis with `*` or `_`, which must be preceded by the start of the string,
whitespace or `>`, and followed by whitespace, `<` or the end of the string.

- Match: `*i*`, `_i_`, `(*p*)`, `>_q_<`.
- Non-match: `snake_case_name`, `a*b*c`, `foo_bar_baz`.
- Caveats:
  - Used directly, `**b**` matches as italic with inner text `*b*`.
    `extract()` unwraps strong spans before searching for italic, so this
    only affects direct use of the constant.
  - The match consumes its trailing context (group [4]), so in
    `*a* *b* *c*` every other emphasis is skipped: `matchAll` returns
    `a` and `c` only.

### `REGEXP_DEL`

Strikethrough with `~~`.

- Match: `~~s~~` gives `[1] = "s"`.
- Caveat: `~~~t~~~` matches with inner text `~t`.

### `REGEXP_CODE`

Legacy single-backtick inline code.

- Match: a single-backtick span around `a` gives `[1] = "a"`.
- Caveats: it does not understand multi-backtick spans or escaped backticks
  (a double-backtick span matches only its inner part; escaped backticks match).
  Prefer `REGEXP_INLINE_CODE`.

### `REGEXP_INLINE_CODE`

Inline code spans delimited by balanced backtick runs, not preceded by a
backslash.

- Match: a single-backtick span around `a` gives `[1]` = one backtick and `[2] = "a"`; a triple-backtick span matches too.
- Non-match: escaped backticks; spans that cross a newline.
- Caveat: the content cannot contain a backtick, so a double-backtick span
  whose content includes a single backtick is not matched as one span.
  `extract()` stores `[2]`.

### `REGEXP_Q`

The custom newsletter quote syntax `:"…"`.

- Match: `:"quote":` gives `[1] = "quote"`.
- Non-match: a quote that spans lines.

### `REGEXP_PARAGRAPH`

Heuristic for text between two line breaks.

- Match: `\npara1\n` gives `[1] = "para1"`.
- Caveats: text on the first line (no preceding line break) and on the last
  line (no following line break) is not matched. `extract()` does not use
  this pattern.

### `REGEXP_BR`

Two or more consecutive line breaks (`\n`, `\r\n` or `\r`).

- Match: `\n\n`, `\n\n\n`, `\r\n\r\n`, `\r\r`.
- Caveat: a single line break is not matched.

## HTML cleanup patterns in detail

- `REGEXP_EMPTY_BLOCKQUOTE`: matches `</blockquote><blockquote>` exactly; no
  whitespace is allowed between the tags.
- `REGEXP_EMPTY_UL`: matches `</ul><ul>` with at most one whitespace
  character between the tags (`</ul> <ul>`, `</ul>\n<ul>`).
- `REGEXP_EMPTY_OL`: same as `REGEXP_EMPTY_UL` for `</ol><ol>`.

## Helper functions

### `extract(markdown): ExtractResult`

Returns all of these keys:

| Key               | Source pattern       | Value                                                    |
| ----------------- | -------------------- | -------------------------------------------------------- |
| `headers`         | `REGEXP_HEADER`      | `{ level, text }`, level = length of `[2]`, text trimmed |
| `links`           | `REGEXP_LINK`        | `{ text, url }`                                          |
| `images`          | `REGEXP_IMAGE`       | `{ alt, url }`                                           |
| `bold`            | `REGEXP_STRONG`      | `[1] ?? [2]`                                             |
| `italic`          | `REGEXP_ITALIC`      | `[3]`, after unwrapping strong spans                     |
| `strikethrough`   | `REGEXP_DEL`         | `[1]`                                                    |
| `blockquotes`     | `REGEXP_BLOCKQUOTE`  | `[1]` (leading space kept)                               |
| `horizontalRules` | `REGEXP_HR`          | whole match `m[0]`                                       |
| `unorderedLists`  | `REGEXP_UL_LIST`     | `[1]`                                                    |
| `orderedLists`    | `REGEXP_OL_LIST`     | `[1]`                                                    |
| `codeBlocks`      | `REGEXP_FENCED_CODE` | `{ language, code }` (`[2]`, `[3]`)                      |
| `inlineCode`      | `REGEXP_INLINE_CODE` | `[2]`                                                    |
| `html`            | `REGEXP_HTML`        | whole match `m[0]`                                       |

Order of work: fenced code is collected and replaced by a private-use
placeholder, then inline code, then everything else runs on the remaining
text. Links, images, emphasis and lists inside code are therefore not
reported. `REGEXP_CODE`, `REGEXP_Q`, `REGEXP_PARAGRAPH` and `REGEXP_BR` are not
used by `extract()`.

### `extractLinks`, `extractImages`, `extractHeaders`

Each removes fenced code (replaced by `\n`) and inline code (replaced by a
space) and then runs the corresponding pattern with `matchAll`. Return types
match the `extract()` keys above. Header text is trimmed; image syntax is
also returned by `extractLinks` (see `REGEXP_LINK`).

### `isParsable(markdown): ParsableResult`

Runs `extract()` and reports `{ parsable, extract?, error?, durationMs }`.
`parsable` is `true` when extraction finishes in under 100 ms. If extraction
throws (for example on non-string input), the result is
`{ parsable: false, error, durationMs }` and `extract` is absent.

### Regex factories

`header()`, `link()`, `image()`, `strong()`, `italic()`, `fencedCode()`,
`ulList()` and `olList()` each return a **new** `RegExp` with the same
`source` and `flags` as `REGEXP_HEADER`, `REGEXP_LINK`, `REGEXP_IMAGE`,
`REGEXP_STRONG`, `REGEXP_ITALIC`, `REGEXP_FENCED_CODE`, `REGEXP_UL_LIST` and
`REGEXP_OL_LIST`. Use them when `.test()` / `.exec()` run in loops so callers
never share `.lastIndex`.

### `parseFrontmatter(markdown): FrontmatterResult` (`markdown-regex/frontmatter`)

Splits an optional `---` YAML frontmatter fence at the very start of the
document and returns `{ data, content, hasFrontmatter }`. Without a closed
fence at the start, `data` is `null`, `content` is the input and
`hasFrontmatter` is `false`. Supported subset: scalars, nested maps with
2-space indentation, inline lists and block lists. Not full YAML 1.2.

### Custom block helpers (`markdown-regex/blocks`)

- `extractCustomBlocks(markdown): CustomBlock[]` blanks fenced code regions
  first (keeping line count), then collects `REGEXP_CUSTOM_BLOCK` matches as
  `{ name, body, raw, index }`. With an empty registry, results are sorted by
  document index. With registered rules, registered names come first by
  `order`, and unregistered names come last.
- `registerBlockRule({ name, order? })` adds or replaces a rule (default
  `order` 100). `listBlockRules()` returns a copy of the registry sorted by
  order then name. `clearBlockRules()` empties it.

### Email helpers (`markdown-regex/email`)

`prepareForEmail(markdown)` is currently an identity stub that returns its
input unchanged. `EMAIL_PACKAGE_VERSION` is a version string constant.

## Known caveats

1. Not CommonMark: no setext headings, reference links, nested emphasis rules
   or indented code blocks.
2. `REGEXP_LINK` also matches image syntax.
3. `REGEXP_BLOCKQUOTE` misses a blockquote on the first line.
4. `REGEXP_UL_LIST` treats `*`-prefixed emphasis lines and `***` as list items,
   and only `*` is a list marker.
5. `REGEXP_ITALIC` used directly matches inside `**bold**`, and skips every
   other emphasis in `*a* *b* *c*` because it consumes trailing context.
6. `REGEXP_FENCED_CODE` on `main` does not recognise a closing fence followed
   by `\r\n` (fix proposed in #483).
7. Link and image URLs keep titles and stop at the first `)`.
8. All patterns are global; watch `.lastIndex` or use factories.
