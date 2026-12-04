import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { describeAwardableFields, extractAwardable, extractDmaCurrentStatus } from "./coral.ts";

/** Recortes (sem dados pessoais) das respostas reais do Coral de homologação para os dois contratos consultados. */
const DESCONSIDERADO = { id: "x", status: "FINISHED", dma: true, regardDma: false, isExempt: false, awardable: "no" };
const SEM_ACAO = { id: "y", status: "FINISHED", dma: false, regardDma: false, isExempt: true, awardable: "yes" };

describe("situação de DMA pelos campos reais do Coral (dma e regardDma)", () => {
  it("dma verdadeiro e regardDma falso: desconsiderado", () => {
    assert.deepEqual(extractDmaCurrentStatus(DESCONSIDERADO), { status: "DESCONSIDERAR", sourceField: "dma" });
  });
  it("os dois falsos: sem ação de DMA (neutro), e não mais “situação não identificada”", () => {
    assert.deepEqual(extractDmaCurrentStatus(SEM_ACAO), { status: "NEUTRO", sourceField: "dma/regardDma" });
  });
  it("regardDma verdadeiro: considerado (Considerar DMA marcado no contrato)", () => {
    assert.deepEqual(extractDmaCurrentStatus({ ...SEM_ACAO, regardDma: true }), { status: "CONSIDERAR", sourceField: "regardDma" });
  });
  it("regardDma vence dma: com os dois verdadeiros, o contrato conta no DMA", () => {
    assert.deepEqual(extractDmaCurrentStatus({ ...SEM_ACAO, dma: true, regardDma: true }), {
      status: "CONSIDERAR",
      sourceField: "regardDma",
    });
  });
  it("só um dos campos vindo da API: usa o que vier", () => {
    assert.equal(extractDmaCurrentStatus({ dma: true }).status, "DESCONSIDERAR");
    assert.equal(extractDmaCurrentStatus({ regardDma: true }).status, "CONSIDERAR");
    assert.equal(extractDmaCurrentStatus({ dma: false }).status, "UNKNOWN");
  });
  it("sem nenhum dos campos: não identifica", () => {
    assert.deepEqual(extractDmaCurrentStatus({ id: "z", status: "OPEN" }), { status: "UNKNOWN", sourceField: null });
    assert.deepEqual(extractDmaCurrentStatus(null), { status: "UNKNOWN", sourceField: null });
  });
  it("campos que não são booleanos (texto) não valem", () => {
    assert.deepEqual(extractDmaCurrentStatus({ dma: "true", regardDma: "false" }), { status: "UNKNOWN", sourceField: null });
  });
  it("os nomes antigos continuam valendo e têm prioridade", () => {
    assert.equal(extractDmaCurrentStatus({ statusDma: "DESCONSIDERAR", dma: false, regardDma: false }).status, "DESCONSIDERAR");
    assert.equal(extractDmaCurrentStatus({ considerar_dma: true }).status, "CONSIDERAR");
  });
});

describe("premiável pelo awardable do acordo comercial (cdpData)", () => {
  it("lê o awardable de cdpData e ignora o da raiz e o dos opcionais (caso real REC001097-26: raiz no, cdpData yes)", () => {
    assert.equal(extractAwardable({ awardable: "no", cdpData: { awardable: "yes" }, optionals: [{ awardable: "no" }] })?.status, "YES");
    assert.equal(extractAwardable({ awardable: "yes", cdpData: { awardable: "no" }, optionals: [{ awardable: "yes" }] })?.status, "NO");
  });
  it("caso real de produção FOR025980-26: cdpData voucher-required (raiz no) é premiável com voucher para exclusão", () => {
    const result = extractAwardable({
      awardable: "no",
      cdpData: { code: "BSPTWEB", awardable: "voucher-required" },
      optionals: [{ awardable: "voucher-required" }],
    });
    assert.deepEqual(result, { status: "VOUCHER_REQUIRED", code: "voucher-required" });
  });
  it("aceita variações e devolve nulo quando não vem; um código desconhecido aparece como veio", () => {
    assert.equal(extractAwardable({ cdpData: { awardable: " YES " } })?.status, "YES");
    assert.equal(extractAwardable({ cdpData: { awardable: "sim" } })?.status, "YES");
    assert.equal(extractAwardable({ cdpData: { awardable: false } })?.status, "NO");
    assert.equal(extractAwardable({ awardable: "yes" }), null);
    assert.equal(extractAwardable({ cdpData: {} }), null);
    assert.equal(extractAwardable({ cdpData: { awardable: null } }), null);
    assert.deepEqual(extractAwardable({ cdpData: { awardable: "talvez" } }), { status: "OTHER", code: "talvez" });
    assert.equal(extractAwardable(null), null);
  });
});

describe("diagnóstico do premiável", () => {
  const SAMPLE = {
    awardable: "no",
    customer: { name: "NOME QUE NAO DEVE APARECER", documentNumber: "00000000000" },
    cdpData: { code: "2DIRIGEM", awardable: "yes", description: "Texto livre" },
    optionals: [{ awardable: "yes", id: 1 }],
    comment: "texto livre do contrato",
  };
  it("lista onde há campos de premiação, com valores curtos, e só nomes do resto", () => {
    const result = describeAwardableFields(SAMPLE);
    assert.deepEqual(result.camposDePremiacao.map((entry) => `${entry.caminho}=${entry.valor}`).sort(), [
      "awardable=no",
      "cdpData.awardable=yes",
      "optionals[0].awardable=yes",
    ]);
    assert.equal(result.cdpDataPresente, true);
    assert.deepEqual(result.chavesDeCdpData, ["code", "awardable", "description"]);
    assert.ok(result.chavesNaRaiz.includes("customer"));
  });
  it("não devolve nenhum valor de dado do cliente nem texto livre", () => {
    const text = JSON.stringify(describeAwardableFields(SAMPLE));
    for (const secret of ["NOME QUE NAO DEVE APARECER", "00000000000", "texto livre do contrato", "Texto livre"])
      assert.ok(!text.includes(secret), secret);
  });
  it("sem cdpData e sem campo de premiação: informa a estrutura vazia", () => {
    const result = describeAwardableFields({ dma: true, status: "OPEN" });
    assert.deepEqual(result, {
      camposDePremiacao: [],
      cdpDataPresente: false,
      cdpCodigo: null,
      chavesDeCdpData: [],
      chavesNaRaiz: ["dma", "status"],
    });
    assert.deepEqual(describeAwardableFields(null).camposDePremiacao, []);
  });
  it("mostra null e o tipo dos campos de premiação sem valor de enumeração, e nunca o texto", () => {
    const result = describeAwardableFields({
      awardable: "no",
      cdpData: { code: "ACORDO-1", awardable: null },
      optionals: [{ awardable: { a: 1 } }],
      premioDescricao: "Um texto bem longo de descricao do premio",
      awardableNote: "abc@123 com espaço",
      awardableTipo: "yes_voucher",
      listaPremios: [1, 2],
    });
    const byPath = Object.fromEntries(result.camposDePremiacao.map((entry) => [entry.caminho, entry.valor]));
    assert.equal(byPath["cdpData.awardable"], "null");
    assert.equal(byPath["awardable"], "no");
    assert.equal(byPath["optionals[0].awardable"], "<objeto>");
    assert.equal(byPath["premioDescricao"], "<texto>");
    assert.equal(byPath["awardableNote"], "<texto>");
    assert.equal(byPath["awardableTipo"], "yes_voucher");
    assert.equal(byPath["listaPremios"], "<lista>");
    assert.equal(result.cdpCodigo, "ACORDO-1");
    assert.ok(!JSON.stringify(result).includes("texto bem longo"));
  });
  it("o código do acordo só aparece se for um código curto", () => {
    assert.equal(describeAwardableFields({ cdpData: { code: "Condutor Adicional Gratis" } }).cdpCodigo, null);
    assert.equal(describeAwardableFields({ cdpData: {} }).cdpCodigo, null);
  });
});
