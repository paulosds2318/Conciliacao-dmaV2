import assert from "node:assert/strict";
import test from "node:test";
import { alertToSend, budgetState, parsePeriod, parseUsage, projection, toBrl } from "./ai-cost.ts";

test("lê o uso do OpenRouter e deixa nulo o que não veio", () => {
  const usage = parseUsage({ prompt_tokens: 1200, completion_tokens: 300, cost: 0.0042, prompt_tokens_details: { cached_tokens: 100 } });
  assert.deepEqual(usage, { promptTokens: 1200, completionTokens: 300, cachedTokens: 100, reasoningTokens: null, costUsd: 0.0042 });
  assert.equal(parseUsage(undefined).costUsd, null);
  assert.equal(parseUsage({ cost: "x" }).costUsd, null);
});

test("converte para real só com custo e cotação válidos", () => {
  assert.ok(Math.abs((toBrl(0.01, 5.5) ?? 0) - 0.055) < 1e-9);
  assert.equal(toBrl(null, 5.5), null);
  assert.equal(toBrl(0.01, null), null);
  assert.equal(toBrl(0.01, 0), null);
});

test("limite do mês: percentual e alertas uma vez por limiar", () => {
  assert.equal(budgetState(40, 100).pct, 40);
  assert.equal(budgetState(40, null).pct, null);
  assert.equal(alertToSend(79, { alert80: false, alert100: false }), null);
  assert.equal(alertToSend(85, { alert80: false, alert100: false }), 80);
  assert.equal(alertToSend(85, { alert80: true, alert100: false }), null);
  assert.equal(alertToSend(100, { alert80: true, alert100: false }), 100);
  assert.equal(alertToSend(120, { alert80: false, alert100: false }), 100);
  assert.equal(alertToSend(120, { alert80: true, alert100: true }), null);
  assert.equal(alertToSend(null, { alert80: false, alert100: false }), null);
});

test("projeção no ritmo atual", () => {
  assert.equal(projection(10, 10, 30), 30);
  assert.equal(projection(5, 0, 30), 150);
});

test("períodos da tela de custos", () => {
  const today = "2026-12-15";
  assert.deepEqual([parsePeriod({}, today).from, parsePeriod({}, today).to], ["2026-12-01", "2026-12-15"]);
  assert.equal(parsePeriod({ periodo: "hoje" }, today).from, "2026-12-15");
  assert.equal(parsePeriod({ periodo: "7d" }, today).from, "2026-12-09");
  const previous = parsePeriod({ periodo: "mesant" }, today);
  assert.deepEqual([previous.from, previous.to], ["2026-11-01", "2026-11-30"]);
  const custom = parsePeriod({ periodo: "custom", de: "2026-12-10", ate: "2026-12-02" }, today);
  assert.deepEqual([custom.from, custom.to], ["2026-12-02", "2026-12-10"]);
  assert.equal(parsePeriod({ periodo: "custom", de: "2026-02-31", ate: "2026-03-01" }, today).mode, "mes");
});
