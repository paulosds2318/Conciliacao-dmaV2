import assert from "node:assert/strict";
import test from "node:test";
import { checkCardDeposit, depositInText } from "./deposit-check.ts";

test("lê o valor escrito depois de caução", () => {
  assert.equal(depositInText("Caução: R$ 15.000,00 (cartão de crédito)"), 15000);
  assert.equal(depositInText("CAUCAO R$ 20.000,00"), 20000);
  assert.equal(depositInText("Valor da caução 15.000,00"), 15000);
  assert.equal(depositInText("Caução\nR$ 15000"), 15000);
});

test("ignora números soltos e textos sem caução", () => {
  assert.equal(depositInText("Contrato: FOR710001-26 caução 2026"), null);
  assert.equal(depositInText("Diária R$ 150,00 e franquia R$ 5.000,00"), null);
  assert.equal(depositInText(null), null);
});

test("vale o maior valor entre o texto e a leitura da IA", () => {
  assert.deepEqual(checkCardDeposit("Caução R$ 15.000,00", null), { found: 15000, ok: true });
  assert.deepEqual(checkCardDeposit("Caução R$ 3.000,00", 18000), { found: 18000, ok: true });
  assert.deepEqual(checkCardDeposit("Caução R$ 3.000,00", null), { found: 3000, ok: false });
  assert.deepEqual(checkCardDeposit("sem nada", null), { found: null, ok: false });
  assert.deepEqual(checkCardDeposit(null, 15000), { found: 15000, ok: true });
});
