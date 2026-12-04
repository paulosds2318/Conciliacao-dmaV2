import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { awardableHeadline, awardableNote, awardableText, parseAwardable } from "./awardable.ts";

describe("premiável: yes, no e voucher-required", () => {
  it("entende os três códigos do Coral", () => {
    assert.deepEqual(parseAwardable("yes"), { status: "YES", code: "yes" });
    assert.deepEqual(parseAwardable("no"), { status: "NO", code: "no" });
    assert.deepEqual(parseAwardable("voucher-required"), { status: "VOUCHER_REQUIRED", code: "voucher-required" });
  });
  it("aceita variações de escrita", () => {
    assert.equal(parseAwardable(" YES ")?.status, "YES");
    assert.equal(parseAwardable("sim")?.status, "YES");
    assert.equal(parseAwardable("Não")?.status, "NO");
    assert.equal(parseAwardable("voucher_required")?.status, "VOUCHER_REQUIRED");
    assert.equal(parseAwardable("Voucher Required")?.status, "VOUCHER_REQUIRED");
    assert.equal(parseAwardable(true)?.status, "YES");
    assert.equal(parseAwardable(false)?.status, "NO");
  });
  it("um código desconhecido aparece como veio, e vazio ou nulo é desconhecido", () => {
    assert.deepEqual(parseAwardable("novo-codigo"), { status: "OTHER", code: "novo-codigo" });
    assert.equal(parseAwardable(null), null);
    assert.equal(parseAwardable(""), null);
    assert.equal(parseAwardable({}), null);
    assert.equal(parseAwardable("x".repeat(100))?.code.length, 40);
  });
  it("na tela o Sim fica em destaque e a condição numa observação; no CSV vai tudo numa linha", () => {
    const voucher = parseAwardable("voucher-required");
    assert.equal(awardableHeadline(voucher), "Sim");
    assert.equal(awardableNote(voucher), "necessário voucher para exclusão");
    assert.equal(awardableText(voucher), "Sim, necessário voucher para exclusão");
    assert.equal(awardableText(parseAwardable("yes")), "Sim");
    assert.equal(awardableNote(parseAwardable("yes")), null);
    assert.equal(awardableText(parseAwardable("no")), "Não");
    assert.equal(awardableText(parseAwardable("novo-codigo")), "novo-codigo");
    assert.equal(awardableText(null), "—");
  });
});
