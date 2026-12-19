import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, beforeEach } from "vitest";
import * as api from "../src/index";
import * as cleanup from "../src/cleanup";
import * as frontmatter from "../src/frontmatter";
import * as blocks from "../src/blocks";
import * as email from "../src/email";

/**
 * Public export surface, helper contracts and sync between the code and
 * docs/patterns-reference.md.
 */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const doc = readFileSync(
  path.join(root, "docs/patterns-reference.md"),
  "utf8"
);

const REGEXP_FLAGS: Record<string, string> = {
  REGEXP_BLOCKQUOTE: "g",
  REGEXP_BR: "g",
  REGEXP_CODE: "g",
  REGEXP_DEL: "g",
  REGEXP_EMPTY_BLOCKQUOTE: "g",
  REGEXP_EMPTY_OL: "g",
  REGEXP_EMPTY_UL: "g",
  REGEXP_FENCED_CODE: "g",
  REGEXP_IMAGE: "g",
  REGEXP_INLINE_CODE: "g",
  REGEXP_ITALIC: "g",
  REGEXP_LINK: "g",
  REGEXP_PARAGRAPH: "g",
  REGEXP_Q: "g",
  REGEXP_STRONG: "g",
  REGEXP_HEADER: "gm",
  REGEXP_HR: "gm",
  REGEXP_OL_LIST: "gm",
  REGEXP_UL_LIST: "gm",
  REGEXP_H2: "gim",
  REGEXP_H3: "gim",
  REGEXP_HTML: "gi",
};

const ROOT_FUNCTIONS = [
  "extract",
  "extractLinks",
  "extractImages",
  "extractHeaders",
  "header",
  "link",
  "image",
  "strong",
  "italic",
  "fencedCode",
  "ulList",
  "olList",
  "isParsable",
];

const sorted = (xs: Iterable<string>) => [...xs].sort();
const keys = (mod: object) => sorted(Object.keys(mod));
const rootApi = api as unknown as Record<string, unknown>;

describe("public export surface", () => {
  it("root exports exactly the documented regexes and helpers", () => {
    expect(keys(api)).toEqual(
      sorted([...Object.keys(REGEXP_FLAGS), ...ROOT_FUNCTIONS])
    );
  });

  it("has no default export", () => {
    expect(rootApi.default).toBeUndefined();
  });

  it("subpaths export exactly their documented names", () => {
    expect(keys(cleanup)).toEqual([
      "REGEXP_EMPTY_BLOCKQUOTE",
      "REGEXP_EMPTY_OL",
      "REGEXP_EMPTY_UL",
    ]);
    expect(keys(frontmatter)).toEqual(["parseFrontmatter"]);
    expect(keys(blocks)).toEqual([
      "REGEXP_CUSTOM_BLOCK",
      "clearBlockRules",
      "extractCustomBlocks",
      "listBlockRules",
      "registerBlockRule",
    ]);
    expect(keys(email)).toEqual(["EMAIL_PACKAGE_VERSION", "prepareForEmail"]);
  });

  it("cleanup subpath re-exports the same instances as the root", () => {
    expect(cleanup.REGEXP_EMPTY_UL).toBe(api.REGEXP_EMPTY_UL);
    expect(cleanup.REGEXP_EMPTY_OL).toBe(api.REGEXP_EMPTY_OL);
    expect(cleanup.REGEXP_EMPTY_BLOCKQUOTE).toBe(api.REGEXP_EMPTY_BLOCKQUOTE);
  });

  it("does not export the internal NEWLINE helper from utils.ts", () => {
    for (const mod of [api, cleanup, frontmatter, blocks, email]) {
      expect(Object.keys(mod)).not.toContain("NEWLINE");
    }
  });

  it("every exported regex is global with the documented flags", () => {
    for (const [name, flags] of Object.entries(REGEXP_FLAGS)) {
      const re = rootApi[name];
      expect(re, name).toBeInstanceOf(RegExp);
      expect((re as RegExp).global, name).toBe(true);
      expect((re as RegExp).flags, name).toBe(flags);
    }
    expect(blocks.REGEXP_CUSTOM_BLOCK.flags).toBe("gm");
  });

  it("shared global regexes keep lastIndex across .test() calls", () => {
    const re = api.link();
    expect(re.test("[a](b) [c](d)")).toBe(true);
    expect(re.lastIndex).toBe(6);
    expect(re.test("[a](b) [c](d)")).toBe(true);
    expect(re.lastIndex).toBe(13);
    expect(re.test("[a](b) [c](d)")).toBe(false);
    re.lastIndex = 0;
    expect(re.test("[a](b)")).toBe(true);
  });
});

describe("regex factories", () => {
  const pairs: [keyof typeof api, RegExp][] = [
    ["header", api.REGEXP_HEADER],
    ["link", api.REGEXP_LINK],
    ["image", api.REGEXP_IMAGE],
    ["strong", api.REGEXP_STRONG],
    ["italic", api.REGEXP_ITALIC],
    ["fencedCode", api.REGEXP_FENCED_CODE],
    ["ulList", api.REGEXP_UL_LIST],
    ["olList", api.REGEXP_OL_LIST],
  ];

  it.each(pairs)(
    "%s() returns a fresh RegExp with the same source and flags",
    (name, base) => {
      const factory = rootApi[name as string] as () => RegExp;
      const a = factory();
      const b = factory();
      expect(a).toBeInstanceOf(RegExp);
      expect(a).not.toBe(b);
      expect(a).not.toBe(base);
      expect(a.source).toBe(base.source);
      expect(a.flags).toBe(base.flags);
      expect(a.lastIndex).toBe(0);
    }
  );

  it("fresh instances do not share lastIndex with the constant", () => {
    const fresh = api.link();
    api.REGEXP_LINK.lastIndex = 3;
    expect(fresh.lastIndex).toBe(0);
    api.REGEXP_LINK.lastIndex = 0;
  });
});

describe("extract helpers", () => {
  const fence = String.fromCharCode(96).repeat(3);
  const tick = String.fromCharCode(96);

  it("extract() returns every documented key", () => {
    expect(sorted(Object.keys(api.extract("")))).toEqual([
      "blockquotes",
      "bold",
      "codeBlocks",
      "headers",
      "horizontalRules",
      "html",
      "images",
      "inlineCode",
      "italic",
      "links",
      "orderedLists",
      "strikethrough",
      "unorderedLists",
    ]);
  });

  it("extract() fills each key from a mixed document", () => {
    const md = [
      "# H1",
      "",
      "> quote",
      "",
      "-----",
      "",
      "* ul",
      "1. ol",
      "",
      "[a](b) ![i](u)",
      "",
      "**bold** and *it* and ~~del~~ and " + tick + "code" + tick,
      "",
      "<div>x</div>",
      "",
    ].join("\n");
    const r = api.extract(md);
    expect(r.headers).toEqual([{ level: 1, text: "H1" }]);
    expect(r.blockquotes).toEqual([" quote"]);
    expect(r.horizontalRules.map((h) => h.trim())).toEqual(["-----"]);
    expect(r.orderedLists).toEqual([" ol"]);
    expect(r.images).toEqual([{ alt: "i", url: "u" }]);
    expect(r.bold).toEqual(["bold"]);
    expect(r.italic).toEqual(["it"]);
    expect(r.strikethrough).toEqual(["del"]);
    expect(r.inlineCode).toEqual(["code"]);
    expect(r.html).toEqual(["<div>", "</div>"]);
  });

  it("extractLinks, extractImages and extractHeaders skip fenced and inline code", () => {
    const md = [
      "# Visible",
      "[seen](1) ![seen](2.png)",
      fence + "md",
      "# Hidden",
      "[hidden](3) ![hidden](4.png)",
      fence,
      tick + "[inline](5) ![inline](6.png) # inline" + tick,
    ].join("\n");
    expect(api.extractLinks(md)).toEqual([
      { text: "seen", url: "1" },
      { text: "seen", url: "2.png" },
    ]);
    expect(api.extractImages(md)).toEqual([{ alt: "seen", url: "2.png" }]);
    expect(api.extractHeaders(md)).toEqual([{ level: 1, text: "Visible" }]);
  });

  it("extractHeaders trims text but keeps closing hashes and computes levels", () => {
    expect(api.extractHeaders("# One   \n### Three\n## Two ##")).toEqual([
      { level: 1, text: "One" },
      { level: 3, text: "Three" },
      { level: 2, text: "Two ##" },
    ]);
  });

  it("extractLinks also reports image syntax (known overlap)", () => {
    expect(api.extractLinks("![alt](img.png) [t](u)")).toEqual([
      { text: "alt", url: "img.png" },
      { text: "t", url: "u" },
    ]);
  });

  it("isParsable reports the extraction and handles non-string input", () => {
    const ok = api.isParsable("# Title");
    expect(ok.parsable).toBe(true);
    expect(ok.extract?.headers).toEqual([{ level: 1, text: "Title" }]);
    expect(ok.durationMs).toBeGreaterThanOrEqual(0);
    const bad = api.isParsable(undefined as unknown as string);
    expect(bad.parsable).toBe(false);
    expect(typeof bad.error).toBe("string");
    expect(bad.extract).toBeUndefined();
  });
});

describe("pattern contracts documented in docs/patterns-reference.md", () => {
  const all = (re: RegExp, s: string) => [
    ...s.matchAll(new RegExp(re.source, re.flags)),
  ];

  it("REGEXP_HEADER ignores 7 hashes, missing space and indentation", () => {
    expect(
      all(api.REGEXP_HEADER, "####### seven\n#nospace\n  # indented")
    ).toEqual([]);
    const [m] = all(api.REGEXP_HEADER, "## Sub ##");
    expect(m[2]).toBe("##");
    expect(m[3]).toBe("Sub ##");
  });

  it("REGEXP_H2 / REGEXP_H3 match only their own level", () => {
    expect(
      all(api.REGEXP_H2, "## Two\n### Three\n##No").map((m) => m[1])
    ).toEqual(["Two"]);
    expect(
      all(api.REGEXP_H3, "### Three\n## Two\n#### Four").map((m) => m[1])
    ).toEqual(["Three"]);
  });

  it("REGEXP_BLOCKQUOTE needs a preceding line break and keeps the leading space", () => {
    expect(all(api.REGEXP_BLOCKQUOTE, "> first")).toEqual([]);
    expect(
      all(api.REGEXP_BLOCKQUOTE, "x\n> second\n&gt; third").map((m) => m[1])
    ).toEqual([" second", " third"]);
  });

  it("REGEXP_HR needs five identical markers without spaces", () => {
    expect(
      all(api.REGEXP_HR, "-----\n---\n- - - - -\n  -----").map((m) => m[1])
    ).toEqual(["-----"]);
  });

  it("REGEXP_UL_LIST only accepts * markers and reports *-emphasis lines", () => {
    expect(all(api.REGEXP_UL_LIST, "- b\n+ c\n  * two")).toEqual([]);
    expect(
      all(api.REGEXP_UL_LIST, "* a\n    * indented").map((m) => m[1])
    ).toEqual([" a", " indented"]);
    expect(api.extract("text\n\n***\n").unorderedLists).toEqual(["**"]);
  });

  it("REGEXP_OL_LIST requires a dot and no indentation", () => {
    expect(
      all(api.REGEXP_OL_LIST, "1. one\n2) two\n  3. indented").map(
        (m) => m[1]
      )
    ).toEqual([" one"]);
  });

  it("REGEXP_HTML matches tags case-insensitively but not comments", () => {
    expect(
      all(api.REGEXP_HTML, "<BR> <!-- c --> <!DOCTYPE html> <b/>").map(
        (m) => m[0]
      )
    ).toEqual(["<BR>", "<b/>"]);
  });

  it("REGEXP_LINK keeps titles in the URL and stops at the first )", () => {
    expect(all(api.REGEXP_LINK, '[x](u "t")').map((m) => m[2])).toEqual([
      'u "t"',
    ]);
    expect(all(api.REGEXP_LINK, "[x](a(b))").map((m) => m[2])).toEqual([
      "a(b",
    ]);
    expect(all(api.REGEXP_LINK, "[ref][1] [a]()")).toEqual([]);
  });

  it("REGEXP_STRONG separates ** and __ branches", () => {
    const ms = all(api.REGEXP_STRONG, "**b** __u__");
    expect([ms[0][1], ms[0][2]]).toEqual(["b", undefined]);
    expect([ms[1][1], ms[1][2]]).toEqual([undefined, "u"]);
    expect(api.extract("__a__ and **b**").bold).toEqual(["a", "b"]);
  });

  it("REGEXP_ITALIC matches inside ** when used directly and skips every other emphasis", () => {
    expect(all(api.REGEXP_ITALIC, "**b**").map((m) => m[3])).toEqual(["*b*"]);
    expect(all(api.REGEXP_ITALIC, "*a* *b* *c*").map((m) => m[3])).toEqual([
      "a",
      "c",
    ]);
    expect(all(api.REGEXP_ITALIC, "snake_case_name foo_bar_baz")).toEqual([]);
  });

  it("REGEXP_INLINE_CODE skips escaped backticks, REGEXP_CODE does not", () => {
    const tick = String.fromCharCode(96);
    const escaped = "\\" + tick + "d\\" + tick;
    expect(all(api.REGEXP_INLINE_CODE, escaped)).toEqual([]);
    expect(all(api.REGEXP_CODE, escaped).map((m) => m[1])).toEqual(["d\\"]);
  });

  it("REGEXP_PARAGRAPH misses the first and last line without surrounding breaks", () => {
    expect(
      all(api.REGEXP_PARAGRAPH, "first\nsecond\nthird").map((m) => m[1])
    ).toEqual(["second"]);
  });

  it("REGEXP_BR matches two or more line breaks of any style", () => {
    expect(
      all(api.REGEXP_BR, "a\nb\n\nc\r\n\r\nd\r\re").map((m) => m[0])
    ).toEqual(["\n\n", "\r\n\r\n", "\r\r"]);
  });

  it("cleanup patterns allow at most one space for lists and none for blockquotes", () => {
    expect(
      all(api.REGEXP_EMPTY_UL, "</ul><ul></ul> <ul></ul>\n<ul></ul>  <ul>")
    ).toHaveLength(3);
    expect(all(api.REGEXP_EMPTY_OL, "</ol> <ol></ol>  <ol>")).toHaveLength(1);
    expect(
      all(
        api.REGEXP_EMPTY_BLOCKQUOTE,
        "</blockquote><blockquote></blockquote> <blockquote>"
      )
    ).toHaveLength(1);
  });

  it("REGEXP_Q matches the newsletter quote syntax on one line", () => {
    expect(
      all(api.REGEXP_Q, ':"a": :"b":\n:"c\nd":').map((m) => m[1])
    ).toEqual(["a", "b"]);
  });

  it("REGEXP_DEL captures inner text", () => {
    expect(all(api.REGEXP_DEL, "~~s~~ ~x~").map((m) => m[1])).toEqual(["s"]);
  });
});

describe("subpath helpers", () => {
  beforeEach(() => blocks.clearBlockRules());

  it("parseFrontmatter splits data and content, or passes input through", () => {
    const r = frontmatter.parseFrontmatter(
      "---\ntitle: T\ntags: [a, b]\n---\n# Body\n"
    );
    expect(r).toEqual({
      data: { title: "T", tags: ["a", "b"] },
      content: "# Body\n",
      hasFrontmatter: true,
    });
    expect(frontmatter.parseFrontmatter("# Body\n")).toEqual({
      data: null,
      content: "# Body\n",
      hasFrontmatter: false,
    });
  });

  it("extractCustomBlocks returns name, body, raw and index in document order", () => {
    const md = ":::note\nhi\n:::\n\n:::warning\ncareful\n:::";
    expect(blocks.extractCustomBlocks(md)).toEqual([
      { name: "note", body: "hi", raw: ":::note\nhi\n:::", index: 0 },
      {
        name: "warning",
        body: "careful",
        raw: ":::warning\ncareful\n:::",
        index: 16,
      },
    ]);
  });

  it("registered rules reorder blocks and listBlockRules returns a copy", () => {
    blocks.registerBlockRule({ name: "warning", order: 1 });
    blocks.registerBlockRule({ name: "note" });
    const listed = blocks.listBlockRules();
    expect(listed).toEqual([
      { name: "warning", order: 1 },
      { name: "note", order: 100 },
    ]);
    listed.pop();
    expect(blocks.listBlockRules()).toHaveLength(2);
    const md = ":::note\nhi\n:::\n\n:::warning\ncareful\n:::";
    expect(blocks.extractCustomBlocks(md).map((b) => b.name)).toEqual([
      "warning",
      "note",
    ]);
  });

  it("email helpers are an identity stub and a version string", () => {
    expect(email.prepareForEmail("# x")).toBe("# x");
    expect(email.EMAIL_PACKAGE_VERSION).toMatch(/^\d+\.\d+\.\d+/);
  });
});

describe("docs/patterns-reference.md stays in sync with the code", () => {
  type Row = { name: string; source: string; flags: string };
  const rows: Row[] = [];
  for (const line of doc.split("\n")) {
    if (!/^\|\s*`REGEXP_[A-Z0-9_]+`\s*\|/.test(line)) continue;
    const cells = line
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split(/(?<!\\)\|/)
      .map((c) => c.trim());
    const unquote = (c: string) => {
      const m = /^(`+) ?([\s\S]*?) ?\1$/.exec(c);
      return m ? m[2] : c;
    };
    rows.push({
      name: unquote(cells[0]),
      source: unquote(cells[1]).replace(/\\\|/g, "|"),
      flags: unquote(cells[2]),
    });
  }

  const exported: Record<string, RegExp> = {};
  for (const [k, v] of Object.entries(api)) {
    if (k.startsWith("REGEXP_") && v instanceof RegExp) exported[k] = v;
  }
  exported.REGEXP_CUSTOM_BLOCK = blocks.REGEXP_CUSTOM_BLOCK;

  it("documents every exported pattern exactly once", () => {
    expect(sorted(rows.map((r) => r.name))).toEqual(
      sorted(Object.keys(exported))
    );
  });

  it("documents the exact source and flags of every pattern", () => {
    for (const row of rows) {
      const re = exported[row.name];
      expect(re, row.name).toBeInstanceOf(RegExp);
      expect(row.source, row.name + " source").toBe(re.source);
      expect(row.flags, row.name + " flags").toBe(re.flags);
    }
  });

  it("mentions every runtime export of every entry point", () => {
    const names = new Set<string>();
    for (const mod of [api, cleanup, frontmatter, blocks, email]) {
      for (const k of Object.keys(mod)) names.add(k);
    }
    for (const name of names) {
      expect(doc.includes("`" + name + "`"), name + " documented").toBe(true);
    }
    for (const sub of [
      "markdown-regex/cleanup",
      "markdown-regex/frontmatter",
      "markdown-regex/blocks",
      "markdown-regex/email",
    ]) {
      expect(doc).toContain(sub);
    }
  });
});
