import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { wasAutoApproved } from "./request-status.ts";

describe("wasAutoApproved", () => {
  it("é automática quando não houve decisão do administrador", () => {
    assert.equal(wasAutoApproved("2026-11-03T10:00:00Z", undefined), true);
  });
  it("é automática quando veio depois de uma recusa do administrador (reabertura)", () => {
    assert.equal(wasAutoApproved("2026-11-03T12:00:00Z", "2026-11-03T10:00:00Z"), true);
  });
  it("não é automática sem o evento de aprovação automática", () => {
    assert.equal(wasAutoApproved(null, "2026-11-03T10:00:00Z"), false);
    assert.equal(wasAutoApproved(undefined, undefined), false);
  });
  it("não é automática quando a decisão do administrador é mais recente", () => {
    assert.equal(wasAutoApproved("2026-11-03T10:00:00Z", "2026-11-03T12:00:00Z"), false);
  });
});

describe("arquivamento (excluir das devolvidas)", () => {
  it("devolvida, com falha de análise ou cancelada podem ser arquivadas, e a arquivada é definitiva", async () => {
    const { canTransition } = await import("./request-status.ts");
    for (const from of ["REJECTED", "ANALYSIS_FAILED", "CANCELLED"] as const) assert.equal(canTransition(from, "ARCHIVED"), true, from);
    for (const from of ["ANALYZING", "PENDING_REVIEW", "EXECUTING", "COMPLETED", "EXECUTION_FAILED", "EXECUTION_UNCERTAIN"] as const)
      assert.equal(canTransition(from, "ARCHIVED"), false, from);
    assert.deepEqual((await import("./request-status.ts")).TRANSITIONS.ARCHIVED, []);
  });
  it("os status arquiváveis da política têm transição para ARCHIVED e a arquivada tem rótulo", async () => {
    const { ARCHIVABLE_STATUSES } = await import("./request-policy.ts");
    const { canTransition, REQUEST_STATUS_LABELS } = await import("./request-status.ts");
    for (const status of ARCHIVABLE_STATUSES) assert.equal(canTransition(status as "REJECTED", "ARCHIVED"), true, status);
    assert.match(REQUEST_STATUS_LABELS.ARCHIVED, /^Arquivada/);
  });
});
