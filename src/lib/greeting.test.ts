import assert from "node:assert/strict";
import test from "node:test";
import { firstName, greetingForHour, greetingNow } from "./greeting.ts";

test("saudação por faixa de horário", () => {
  assert.equal(greetingForHour(5), "Bom dia");
  assert.equal(greetingForHour(11), "Bom dia");
  assert.equal(greetingForHour(12), "Boa tarde");
  assert.equal(greetingForHour(17), "Boa tarde");
  assert.equal(greetingForHour(18), "Boa noite");
  assert.equal(greetingForHour(2), "Boa noite");
});

test("usa o horário de São Paulo e escreve a data por extenso", () => {
  // 13:00 UTC = 10:00 em São Paulo (UTC-3)
  const morning = greetingNow(new Date("2026-12-16T13:00:00Z"));
  assert.equal(morning.greeting, "Bom dia");
  assert.equal(morning.date, "quarta-feira, 16 de dezembro de 2026");
  // 01:00 UTC do dia 17 = 22:00 do dia 16 em São Paulo
  assert.equal(greetingNow(new Date("2026-12-17T01:00:00Z")).greeting, "Boa noite");
});

test("primeiro nome", () => {
  assert.equal(firstName("Ana Souza"), "Ana");
  assert.equal(firstName("  Paulo "), "Paulo");
});
