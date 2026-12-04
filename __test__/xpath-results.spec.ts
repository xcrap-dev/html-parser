/**
 * Tests for XPath results carrying real HTML, and for `HTMLElement` getters
 * not panicking on text-only / empty elements.
 *
 * Regression tests for the XPath-result bug: XPath results used to be built
 * from `node.string_value()`, so `outerHTML` was only the element's text and
 * `tagName` / `id` / `attributes` / `innerHTML` were wrong or broken. These
 * tests would have failed before that fix.
 *
 * The `innerHTML` panic tests cover `HTMLElement::inner_html()`, which used
 * to `unwrap()` the fragment parse and panic on text-only / empty
 * `outerHTML`.
 */
import test from "ava"

import { HTMLParser, HTMLElement, css, xpath } from "../index"
import { HTML } from "./fixtures"

// ─── XPath selectFirst — real outerHTML ──────────────────────────────────────

test("XPath selectFirst — outerHTML contains the element tags, not just text", (t) => {
  const parser = new HTMLParser(HTML)
  const el = parser.selectFirst({ query: xpath("//h1") }) as HTMLElement
  t.true(el.outerHTML.includes("<h1"))
  t.true(el.outerHTML.includes("Hello World"))
  t.true(el.outerHTML.includes("</h1>"))
})

test("XPath selectFirst — tagName is the element tag, not UNKNOWN", (t) => {
  const parser = new HTMLParser(HTML)
  t.is((parser.selectFirst({ query: xpath("//h1") }) as HTMLElement).tagName, "H1")
  t.is((parser.selectFirst({ query: xpath("//article") }) as HTMLElement).tagName, "ARTICLE")
  t.is((parser.selectFirst({ query: xpath("//a[@id='main-link']") }) as HTMLElement).tagName, "A")
})

test("XPath selectFirst — id, className and classList come from the element", (t) => {
  const parser = new HTMLParser(HTML)
  const heading = parser.selectFirst({ query: xpath("//h1") }) as HTMLElement
  t.is(heading.id, null)
  t.is(heading.className, "title highlight")
  t.deepEqual(heading.classList, ["title", "highlight"])

  const header = parser.selectFirst({ query: xpath("//header") }) as HTMLElement
  t.is(header.id, "main-header")
  t.deepEqual(header.classList, ["header", "sticky"])
})

test("XPath selectFirst — attributes and getAttribute work", (t) => {
  const parser = new HTMLParser(HTML)
  const article = parser.selectFirst({ query: xpath("//article[@id='post-1']") }) as HTMLElement
  t.is(article.getAttribute("data-author"), "alice")
  t.is(article.getAttribute("data-views"), "120")
  t.is(article.attributes["id"], "post-1")
  t.is(article.attributes["class"], "post featured")

  const link = parser.selectFirst({ query: xpath("//a[@id='main-link']") }) as HTMLElement
  t.is(link.getAttribute("href"), "https://example.com")
  t.is(link.getAttribute("data-track"), "cta")
})

test("XPath selectFirst — innerHTML contains child markup", (t) => {
  const parser = new HTMLParser(HTML)
  const article = parser.selectFirst({ query: xpath("//article[@id='post-1']") }) as HTMLElement
  t.true(article.innerHTML.includes("<h2"))
  t.true(article.innerHTML.includes("First Post"))
  t.true(article.innerHTML.includes("<p"))
  t.false(article.innerHTML.includes("<article"))
})

test("XPath selectFirst — text still works", (t) => {
  const parser = new HTMLParser(HTML)
  const article = parser.selectFirst({ query: xpath("//article[@id='post-1']") }) as HTMLElement
  t.true(article.text.includes("First Post"))
  t.true(article.text.includes("First excerpt"))
})

// ─── XPath selectMany — real outerHTML ───────────────────────────────────────

test("XPath selectMany — every result carries real outerHTML and tagName", (t) => {
  const parser = new HTMLParser(HTML)
  const items = parser.selectMany({ query: xpath("//li[@class='tag']") })
  t.is(items.length, 4)
  for (const item of items) {
    t.true(item.outerHTML.includes("<li"))
    t.true(item.outerHTML.includes("</li>"))
    t.is(item.tagName, "LI")
  }
  t.deepEqual(
    items.map((el) => el.text.trim()),
    ["rust", "napi", "nodejs", "wasm"],
  )
})

test("XPath selectMany — void elements have no closing tag", (t) => {
  const parser = new HTMLParser(`<div><img src="x.png" alt="pic"><br></div>`)
  const img = parser.selectFirst({ query: xpath("//img") }) as HTMLElement
  t.true(img.outerHTML.includes("<img"))
  t.true(img.outerHTML.includes('src="x.png"'))
  t.false(img.outerHTML.includes("</img>"))
  t.is(img.tagName, "IMG")
})

// ─── XPath non-element nodes — no panic, safe defaults ───────────────────────

test("XPath text node — outerHTML is the text and getters do not throw", (t) => {
  const parser = new HTMLParser(HTML)
  const el = parser.selectFirst({ query: xpath("//h1/text()") }) as HTMLElement
  t.not(el, null)
  t.is(el.outerHTML, "Hello World")
  t.notThrows(() => {
    t.is(el.text.trim(), "Hello World")
    t.is(el.innerHTML, "")
    t.is(el.tagName, "UNKNOWN")
    t.is(el.id, null)
    t.deepEqual(el.attributes, {})
  })
})

// ─── Empty / text-only elements — no panic ───────────────────────────────────

test("HTMLElement.innerHTML — returns empty string for an empty element, no panic", (t) => {
  const parser = new HTMLParser(`<div></div>`)
  const el = parser.selectFirst({ query: css("div") }) as HTMLElement
  t.notThrows(() => {
    t.is(el.innerHTML, "")
    t.is(el.text, "")
  })
})

test("HTMLElement.innerHTML — returns empty string for an empty XPath element, no panic", (t) => {
  const parser = new HTMLParser(`<div></div>`)
  const el = parser.selectFirst({ query: xpath("//div") }) as HTMLElement
  t.notThrows(() => {
    t.is(el.innerHTML, "")
    t.is(el.text, "")
    t.is(el.tagName, "DIV")
  })
  t.true(el.outerHTML.includes("<div"))
})

test("HTMLElement getters — do not throw on a text-only XPath result", (t) => {
  const parser = new HTMLParser(HTML)
  const el = parser.selectFirst({ query: xpath("//li[@class='tag']") }) as HTMLElement
  t.notThrows(() => {
    void el.outerHTML
    void el.innerHTML
    void el.text
    void el.id
    void el.tagName
    void el.className
    void el.classList
    void el.attributes
    void el.getAttribute("class")
    void el.firstChild
    void el.children
  })
})
