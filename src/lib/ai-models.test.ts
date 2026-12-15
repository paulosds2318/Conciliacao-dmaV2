import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_AI_MODEL, acceptsFiles, perMillion, validateModelChoice } from "./ai-models.ts";

const catalog = [
  { modelId: "a/leitor", acceptsFiles: true },
  { modelId: "b/leitor", acceptsFiles: true },
  { modelId: "c/so-texto", acceptsFiles: false },
];

test("o padrão do sistema é o deepseek", () => {
  assert.equal(DEFAULT_AI_MODEL, "deepseek/deepseek-v4.1-flash-1017");
});

test("preço por token vira preço por 1 milhão de tokens", () => {
  assert.ok(Math.abs((perMillion("0.00000015") ?? 0) - 0.15) < 1e-9);
  assert.equal(perMillion(null), null);
  assert.equal(perMillion("x"), null);
});

test("só vale como leitor de documentos o modelo que aceita arquivo ou imagem", () => {
  assert.equal(acceptsFiles(["text", "image", "file"]), true);
  assert.equal(acceptsFiles(["text"]), false);
  assert.equal(acceptsFiles(undefined), false);
});

test("validação do modelo escolhido", () => {
  assert.deepEqual(validateModelChoice(" a/leitor ", "", catalog), { ok: true, primary: "a/leitor", fallback: null });
  assert.deepEqual(validateModelChoice("a/leitor", "b/leitor", catalog), { ok: true, primary: "a/leitor", fallback: "b/leitor" });
  assert.equal(validateModelChoice("", "", catalog).ok, false);
  assert.match(String((validateModelChoice("a/leitor", "a/leitor", catalog) as { error: string }).error), /diferente/);
  assert.match(String((validateModelChoice("c/so-texto", "", catalog) as { error: string }).error), /não lê PDF/);
  assert.match(String((validateModelChoice("x/inexistente", "", catalog) as { error: string }).error), /não está na lista/);
  // sem catálogo sincronizado não há como conferir: aceita o que foi digitado
  assert.equal(validateModelChoice("x/qualquer", "", []).ok, true);
});
