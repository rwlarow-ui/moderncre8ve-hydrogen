import assert from "node:assert/strict";
import test from "node:test";
import { demoteHeadingOnes } from "../app/utils/description-html.ts";

test("demotes every h1 in description HTML to h2", () => {
  assert.equal(
    demoteHeadingOnes(
      '<h1>The Mansfield</h1><p>Text</p><H1 class="x" id="a">Again</H1>',
    ),
    '<h2>The Mansfield</h2><p>Text</p><h2 class="x" id="a">Again</h2>',
  );
});

test("leaves other tags and text alone", () => {
  const html = "<h2>Two</h2><h10>odd</h10><p>An h1 in text, 1 < 2</p>";
  assert.equal(demoteHeadingOnes(html), html);
  assert.equal(demoteHeadingOnes(""), "");
});
