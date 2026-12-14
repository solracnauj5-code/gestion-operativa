import test from "node:test";
import assert from "node:assert/strict";

import { escapeHtml, formatNumber, csvCell } from "../utils.js";

test("escapeHtml protege contenido dinámico", () => {
  assert.equal(escapeHtml(`<script>"x"&'`), "&lt;script&gt;&quot;x&quot;&amp;&#39;");
});

test("formatNumber usa el separador argentino", () => {
  assert.equal(formatNumber(1234.5), "1.234,5");
});

test("csvCell evita fórmulas y duplica comillas", () => {
  assert.equal(csvCell("=SUMA(A1:A2)"), `"'=SUMA(A1:A2)"`);
  assert.equal(csvCell('A "B"'), `"A ""B"""`);
});
