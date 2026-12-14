import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("la navegación no muestra la sección Ubicaciones", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.doesNotMatch(html, /data-view="locations"/);
});
