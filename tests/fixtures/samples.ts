/**
 * Salvaged samples from the retired JavaScript test fixtures.
 *
 * These constants preserve the useful Markdown snippets that lived under
 * tests/{blockquote,br,code,del,em,...}/content.md and tests/fixtures/*.js
 * so they can drive modern TypeScript suites and recipes after the legacy
 * .js tests are removed.
 *
 * Source of the original content: pre-#484 main branch.
 */

export const MARKDOWN_SAMPLES = {
  header: '\n# Title\n\nSome paragraph text here.\n\n## Section\n\nMore text.\n',
  image: '![alt text](https://example.com/image.png)',
  link: 'Check out [this link](https://example.com) for more.',
  strong: 'This is **bold text** in a sentence.',
  del: 'This is ~~strikethrough~~ text.',
  code: 'Use `inline code` like this.',
  blockquote: '\n> This is a blockquote.\n',
  hr: '\n-----\n',
  paragraph: '\nThis is a paragraph.\n',
  br: '\nFirst paragraph.\n\nSecond paragraph.\n',
  em: ' _italic text_ here',
  quote: ':"This is a quote":',
  emptyBlockquote: '</blockquote><blockquote>',
  ulList: '\n* Item one\n* Item two\n',
  olList: '\n1. First item\n2. Second item\n',
} as const;

export const FULL_MARKDOWN = `
# Main Title

This is a paragraph with **bold**, _italic_, and \`code\`.

> This is a blockquote

## Section

Here is a [link](https://example.com) and an ![image](https://example.com/img.png).

* Unordered item 1
* Unordered item 2

1. Ordered item 1
2. Ordered item 2

-----

~~strikethrough~~ and :"quoted":

`;

export const HEADER_SAMPLES = {
  valid: [
    '\n# Header 1',
    '\n## Header 2',
    '\n### Header 3',
    '\n#### Header 4',
    '\n# Combatting Increased Cybersecurity Gaps During The Pandemic',
  ],
  invalid: ['No header here', 'Just plain text', ''],
} as const;

export const LIST_SAMPLES = {
  ul: {
    valid: ['\n* Item 1\n* Item 2\n', '\n* First item\n', '\n    * Nested item\n'],
    invalid: ['Item 1\nItem 2', '1. Ordered item', 'plain text'],
  },
  ol: {
    valid: ['\n1. First item', '\n2. Second item', '\n10. Tenth item'],
    invalid: ['* Unordered item', 'plain text', ''],
  },
} as const;

/** Key content.md snippets that contained realistic multi-element Markdown. */
export const CONTENT_SNIPPETS = {
  em: `_Magic Behind Test Automation_

_I test, therefore it works._

_Today most companies continue to demand faster releases and innovative software to stand up to the dynamic market scenario and steep competition._

** _I AM SO BOLD and ME TOO_ **    

**_YEP_**   *dd*

<strong>*yy*</strong>`,
  header: `# Combatting Increased Cybersecurity Gaps During The Pandemic

Successful DevOps tea#ms #this #1 are more likely to tie their tech projects to revenue, mainly because it’s the #1 metric for their performance.

 [around 55 percent of specialists](https://www.techrepublic.com/article/security-faux-pas-56-of-employees-use-personal-computers-to-wfh/#:~:text=During%20this%20unexpected%20remote%20work,protocols%20are%20on%20their%20devices.)

# Combatting Increased Cybersecurity Gaps During The Pandemic


#### [Linkedin page of LLazyEmail](https://www.linkedin.com/company/llazyemail/)`,
  br: `**AD Link: [https://bit.ly/3pGj1Zq](https://bit.ly/3pGj1Zq)**

**AD Copy: Buy NordVPN's 2-year plan and get +3 months for free.**

**They want to change this AD Copy to: Black Friday ONLY! Buy NordVPN's 2-year plan and get +3 months FREE**




[around 55 percent of specialists](https://www.techrepublic.com/article/security-faux-pas-56-of-employees-use-personal-computers-to-wfh/#:~:text=During%20this%20unexpected%20remote%20work,protocols%20are%20on%20their%20devices.)


## [Linkedin page of LLazyEmail](https://www.linkedin.com/company/llazyemail/)`,
} as const;
