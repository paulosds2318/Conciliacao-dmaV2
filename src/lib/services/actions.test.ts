import assert from "node:assert/strict";
import test from "node:test";
import { actionLabel, coralAction, isRequestAction } from "./actions.ts";
import { requiredDocumentKinds, requiresVoucher } from "./request-policy.ts";

test("proteção do cartão: só o contrato, e o Coral recebe um desconsiderar", () => {
  assert.equal(actionLabel("DESCONSIDERAR_DMA_CARTAO"), "Desconsiderar (Proteção do cartão de crédito)");
  assert.equal(coralAction("DESCONSIDERAR_DMA_CARTAO"), "DESCONSIDERAR_DMA");
  assert.equal(coralAction("CONSIDERAR_DMA"), "CONSIDERAR_DMA");
  assert.equal(requiresVoucher("DESCONSIDERAR_DMA_CARTAO"), false);
  assert.deepEqual(requiredDocumentKinds("DESCONSIDERAR_DMA_CARTAO"), ["CONTRACT"]);
  assert.equal(requiresVoucher("DESCONSIDERAR_DMA"), true);
});

test("só as três ações são aceitas", () => {
  assert.equal(isRequestAction("DESCONSIDERAR_DMA_CARTAO"), true);
  assert.equal(isRequestAction("OUTRA"), false);
});
