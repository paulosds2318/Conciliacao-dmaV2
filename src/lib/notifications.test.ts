import assert from "node:assert/strict";
import test from "node:test";
import { approvedNotice, batchFinishedNotice, executionProblemNotice, newRequestNotice, rejectedNotice } from "./notifications.ts";

const request = { contractName: "CNF011109-26", actionType: "DESCONSIDERAR_DMA" };

test("solicitação nova avisa o administrador e leva à tela de aprovação", () => {
  const notice = newRequestNotice(request, "Ana Souza");
  assert.equal(notice.href, "/analise");
  assert.match(notice.message, /CNF011109-26 · Desconsiderar DMA · enviada por Ana Souza/);
});

test("aprovada e reprovada levam quem abriu para as suas solicitações", () => {
  assert.equal(approvedNotice(request).href, "/minhas-solicitacoes");
  const rejected = rejectedNotice(request, "Voucher ilegível", false);
  assert.equal(rejected.title, "Solicitação reprovada");
  assert.match(rejected.message, /Voucher ilegível/);
  assert.equal(rejectedNotice(request, null, true).title, "Solicitação recusada na validação");
});

test("motivo muito longo é cortado no aviso", () => {
  assert.ok(rejectedNotice(request, "x".repeat(500), false).message.length < 200);
});

test("falha na execução avisa com destinos diferentes para quem abriu e para o administrador", () => {
  assert.equal(executionProblemNotice(request, false, true).href, "/analise");
  assert.equal(executionProblemNotice(request, true, false).href, "/minhas-solicitacoes");
  assert.match(executionProblemNotice(request, true, false).title, /incerto/);
});

test("planilha concluída diferencia sucesso de pendências", () => {
  assert.equal(batchFinishedNotice("lote.xlsx", true).title, "Planilha concluída");
  assert.match(batchFinishedNotice("lote.xlsx", false).title, /pendências/);
});
