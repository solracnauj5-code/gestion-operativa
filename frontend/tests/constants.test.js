import test from "node:test";
import assert from "node:assert/strict";

import { STOCK_TYPES } from "../constants.js";

test("solo admite tintas, papel y máquinas", () => {
  assert.deepEqual(
    STOCK_TYPES.map(stockType => stockType.value),
    ["TIN", "PAP", "MAQ"]
  );
});
