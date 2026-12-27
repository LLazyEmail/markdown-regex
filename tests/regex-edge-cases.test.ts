import { afterEach, describe, expect, it, vi } from "vitest";
import {
  extract,
  extractHeaders,
  extractImages,
  extractLinks,
  isParsable,
  REGEXP_BR,
  REGEXP_FENCED_CODE,
  REGEXP_HEADER,
} from "../src/index";
import { NEWLINE } from "../packages/core/src/utils";
import { parseFrontmatter } from "../src/frontmatter";
import {
  clearBlockRules,
  extractCustomBlocks,
  listBlockRules,
  registerBlockRule,
} from "../src/blocks";

const EMPTY_RESULT = {
  headers: [],
  links: [],
  images: [],
  bold: [],
  italic: [],
  strikethrough: [],
  blockquotes: [],
  horizontalRules: [],
  unorderedLists: [],
  orderedLists: [],
  codeBlocks: [],
  inlineCode: [],
  html: [],
};

describe("extract: empty and whitespace input", () => {
  it.each(["", "   ", "\n\n", "\r\n\r\n", "\t \n  \t"])(
    "returns empty collections for %j",
    (input) => {
      expect(extract(input)).toEqual(EMPTY_RESULT);
    }
  );

  it("throws on non-string input, which isParsable reports", () => {
    expect(() => extract(null as unknown as string)).toThrow(TypeError);
  });
});

describe("fenced code with Windows (CRLF) line endings", () => {
  it("extracts a CRLF fence at the start of the document", () => {
    expect(extract("```js\r\nconst a = 1;\r\n```\r\n").codeBlocks).toEqual([
      { language: "js", code: "const a = 1;" },
    ]);
  });

  it("extracts a CRLF fence whose closing fence is followed by CRLF later in the document", () => {
    const md =
      "# T\r\n\r\n```ts\r\nlet x = 1;\r\nlet y = 2;\r\n```\r\n\r\nafter\r\n";
    expect(extract(md).codeBlocks).toEqual([
      { language: "ts", code: "let x = 1;\r\nlet y = 2;" },
    ]);
  });

  it("extracts a tilde fence followed by CRLF", () => {
    expect(extract("~~~\r\nplain\r\n~~~\r\n").codeBlocks).toEqual([
      { language: "", code: "plain" },
    ]);
  });

  it("extracts a fence followed by a lone CR", () => {
    expect(extract("```\r\nx\r\n```\r").codeBlocks).toEqual([
      { language: "", code: "x" },
    ]);
  });

  it("still extracts LF fences and fences at end of input", () => {
    expect(extract("```js\nx\n```\n").codeBlocks).toEqual([
      { language: "js", code: "x" },
    ]);
    expect(extract("```js\r\nx\r\n```").codeBlocks).toEqual([
      { language: "js", code: "x" },
    ]);
    expect([..."```\nx\n```".matchAll(REGEXP_FENCED_CODE)]).toHaveLength(1);
  });

  it("does not report an unclosed fence", () => {
    expect(extract("```js\r\ncode never closed").codeBlocks).toEqual([]);
  });

  it("does not treat links inside a CRLF fence as links", () => {
    const md =
      "```md\r\n[inside](https://in.example)\r\n```\r\n[outside](https://out.example)\r\n";
    expect(extract(md).links).toEqual([
      { text: "outside", url: "https://out.example" },
    ]);
    expect(extractLinks(md)).toEqual([
      { text: "outside", url: "https://out.example" },
    ]);
  });

  it("ignores ::: blocks inside a CRLF fenced code block (blocks package)", () => {
    clearBlockRules();
    const md =
      "```\r\n:::note\r\nhi\r\n:::\r\n```\r\n\r\n:::tip\r\nout\r\n:::\r\n";
    expect(extractCustomBlocks(md).map((b) => b.name)).toEqual(["tip"]);
  });
});

describe("CRLF headers, blockquotes and breaks", () => {
  it("extracts headers across CRLF and CR line endings", () => {
    expect(extract("# One\r\n## Two\r\n### Three\r\n").headers).toEqual([
      { level: 1, text: "One" },
      { level: 2, text: "Two" },
      { level: 3, text: "Three" },
    ]);
    expect(extractHeaders("# A\r# B\r").map((h) => h.text)).toEqual([
      "A",
      "B",
    ]);
  });

  it("trims trailing whitespace from header text", () => {
    expect(extract("# Title   \r\n").headers).toEqual([
      { level: 1, text: "Title" },
    ]);
  });

  it("does not treat 7+ hashes as a header", () => {
    expect(extract("####### seven\n").headers).toEqual([]);
    expect([..."####### seven".matchAll(REGEXP_HEADER)]).toHaveLength(0);
  });

  it("matches REGEXP_BR on CRLF blank lines", () => {
    expect("\r\n\r\n".match(REGEXP_BR)).not.toBeNull();
    expect(new RegExp(NEWLINE).test("\r\n")).toBe(true);
    expect(new RegExp(`^${NEWLINE}$`).test("\r")).toBe(true);
  });

  it("extracts blockquotes with CRLF endings", () => {
    expect(extract("intro\r\n> quoted\r\n").blockquotes).toEqual([" quoted"]);
  });
});

describe("unicode and emoji", () => {
  it("keeps Cyrillic and emoji in headers, links and images", () => {
    const e = extract(
      "# Заголовок 😀\n\n[посилання](https://приклад.укр) ![🖼 фото](img/фото.png)\n"
    );
    expect(e.headers).toEqual([{ level: 1, text: "Заголовок 😀" }]);
    expect(e.images).toEqual([{ alt: "🖼 фото", url: "img/фото.png" }]);
    expect(e.links).toContainEqual({
      text: "посилання",
      url: "https://приклад.укр",
    });
  });
});

describe("malformed or tricky links and images", () => {
  it("ignores reference-style links", () => {
    expect(extract("[a][b]").links).toEqual([]);
  });

  it("stops the URL at the first closing parenthesis", () => {
    expect(extract("[a](https://x/a(b))").links).toEqual([
      { text: "a", url: "https://x/a(b" },
    ]);
  });

  it("keeps a link title as part of the captured URL (current regex behaviour)", () => {
    expect(extract('[a](https://x "t")').links).toEqual([
      { text: "a", url: 'https://x "t"' },
    ]);
  });

  it("reports image syntax through the link pattern as well (known overlap)", () => {
    expect(extractImages("![a](x.png) [b](y)")).toEqual([
      { alt: "a", url: "x.png" },
    ]);
    expect(extractLinks("![a](x.png) [b](y)")).toEqual([
      { text: "a", url: "x.png" },
      { text: "b", url: "y" },
    ]);
  });

  it("allows empty alt text", () => {
    expect(extract("![](x.png)").images).toEqual([{ alt: "", url: "x.png" }]);
  });
});

describe("emphasis edge cases", () => {
  it("finds italic nested inside bold without reporting bold as italic", () => {
    const e = extract("**bold *it* bold**");
    expect(e.bold).toEqual(["bold *it* bold"]);
    expect(e.italic).toEqual(["it"]);
  });

  it("does not treat snake_case underscores as italic", () => {
    expect(extract("foo_bar_baz").italic).toEqual([]);
  });

  it("does not treat escaped asterisks as italic", () => {
    expect(extract("\\*not italic\\*").italic).toEqual([]);
  });

  it("does not treat escaped backticks as inline code", () => {
    expect(extract("\\`not code\\`").inlineCode).toEqual([]);
  });

  it("does not report code placeholders as bold", () => {
    const e = extract("```\n__x__\n```\n`__y__`\n**real**");
    expect(e.bold).toEqual(["real"]);
  });
});

describe("isParsable", () => {
  afterEach(() => vi.restoreAllMocks());

  it("returns parsable with the extraction for normal input", () => {
    const r = isParsable("# Title\n\n[a](b)");
    expect(r.parsable).toBe(true);
    expect(r.error).toBeUndefined();
    expect(r.extract?.headers).toEqual([{ level: 1, text: "Title" }]);
    expect(r.extract?.links).toEqual([{ text: "a", url: "b" }]);
    expect(r.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("handles empty input", () => {
    const r = isParsable("");
    expect(r.parsable).toBe(true);
    expect(r.extract).toEqual(EMPTY_RESULT);
  });

  it("reports not parsable when extraction exceeds the soft time bound", () => {
    vi.spyOn(performance, "now")
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(250);
    const r = isParsable("# slow");
    expect(r.parsable).toBe(false);
    expect(r.durationMs).toBe(250);
    expect(r.extract?.headers).toEqual([{ level: 1, text: "slow" }]);
  });

  it("captures Error messages when extraction throws", () => {
    const r = isParsable(null as unknown as string);
    expect(r.parsable).toBe(false);
    expect(r.error).toMatch(/matchAll/);
    expect(r.extract).toBeUndefined();
  });

  it("stringifies non-Error throws", () => {
    const bad = {
      matchAll() {
        throw "boom";
      },
    } as unknown as string;
    const r = isParsable(bad);
    expect(r.parsable).toBe(false);
    expect(r.error).toBe("boom");
  });
});

describe("frontmatter edge cases", () => {
  it("parses CRLF frontmatter", () => {
    const r = parseFrontmatter(
      "---\r\ntitle: X\r\ntags: [a, b]\r\n---\r\nbody\r\n"
    );
    expect(r.hasFrontmatter).toBe(true);
    expect(r.data).toEqual({ title: "X", tags: ["a", "b"] });
    expect(r.content).toBe("body\r\n");
  });

  it("leaves an unclosed fence untouched", () => {
    const md = "---\ntitle: X\nbody";
    expect(parseFrontmatter(md)).toEqual({
      data: null,
      content: md,
      hasFrontmatter: false,
    });
  });

  it("does not treat a fence that is not at the start as frontmatter", () => {
    const md = "\n---\ntitle: X\n---\n";
    expect(parseFrontmatter(md).hasFrontmatter).toBe(false);
  });

  it("strips quotes and coerces scalars", () => {
    const r = parseFrontmatter(`---
a: "quoted: colon"
b: 'single'
c: ~
d: -4
e: 2.5
f: [1, two, true, ""]
---
`);
    expect(r.data).toEqual({
      a: "quoted: colon",
      b: "single",
      c: null,
      d: -4,
      e: 2.5,
      f: [1, "two", true, ""],
    });
  });

  it("parses block lists with maps, empty items, and comments", () => {
    const r = parseFrontmatter(`---
# top comment
items:
  - name: a
  - b
  -
  - k:
      z: 1

  # between items
  - last
---
x`);
    expect(r.data).toEqual({
      items: [{ name: "a" }, "b", "", { k: { z: 1 } }, "last"],
    });
  });

  it("parses maps nested three levels deep and returns to outer levels", () => {
    const r = parseFrontmatter(`---
a:
  b:
    c: 1
  d: 2
e: 3
---
`);
    expect(r.data).toEqual({ a: { b: { c: 1 }, d: 2 }, e: 3 });
  });

  it("skips orphan list items", () => {
    const r = parseFrontmatter(`---
- orphan
b: 2
---
`);
    expect(r.data).toEqual({ b: 2 });
  });

  it("treats multiline markers as empty maps (out of scope YAML)", () => {
    const r = parseFrontmatter(`---
a: |
  x
b: >
  y
---
`);
    expect(r.data).toEqual({ a: {}, b: {} });
  });

  it("returns an empty object for frontmatter without key/value pairs", () => {
    const r = parseFrontmatter("---\n: : :\n---\nx");
    expect(r.hasFrontmatter).toBe(true);
    expect(r.data).toEqual({});
    expect(r.content).toBe("x");
  });

  it("does not pollute Object.prototype via a __proto__ key", () => {
    parseFrontmatter("---\n__proto__:\n  polluted: yes\n---\n");
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe("custom block edge cases", () => {
  it("extracts CRLF blocks and tolerates trailing spaces on fences", () => {
    clearBlockRules();
    const blocks = extractCustomBlocks(
      ":::note\r\nhi\r\n:::\r\n\r\n:::tip  \nx\n:::  "
    );
    expect(blocks.map((b) => [b.name, b.body])).toEqual([
      ["note", "hi"],
      ["tip", "x"],
    ]);
  });

  it("ignores unclosed blocks", () => {
    clearBlockRules();
    expect(extractCustomBlocks(":::note\nhi")).toEqual([]);
  });

  it("replaces an existing rule and orders unknown blocks last, ties by index", () => {
    clearBlockRules();
    registerBlockRule({ name: "note" });
    registerBlockRule({ name: "note", order: 5 });
    registerBlockRule({ name: "warning", order: 1 });
    expect(listBlockRules().map((r) => r.name)).toEqual(["warning", "note"]);
    const md =
      ":::other\no\n:::\n\n:::note\nn\n:::\n\n:::misc\nm\n:::\n\n:::warning\nw\n:::\n";
    expect(extractCustomBlocks(md).map((b) => b.name)).toEqual([
      "warning",
      "note",
      "other",
      "misc",
    ]);
    clearBlockRules();
  });
});
