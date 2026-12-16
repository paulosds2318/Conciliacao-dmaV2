import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { HELP_AREAS, HELP_FAQ, TOUR_STEPS, canSee } from "./help-content.ts";
import { menuFor, roleOf, type Role } from "./menu.ts";

const ROLES: Role[] = ["admin", "attendant"];
const hrefs = (role: Role) => [...menuFor(role).main, ...menuFor(role).admin].map((item) => item.href);

describe("perfis e menu", () => {
  it("só 'admin' é administrador; qualquer outro valor é atendente", () => {
    assert.equal(roleOf("admin"), "admin");
    assert.equal(roleOf("attendant"), "attendant");
    assert.equal(roleOf(undefined), "attendant");
    assert.equal(roleOf("analyst"), "attendant");
  });
  it("cada perfil vê só o que é dele no menu", () => {
    assert.ok(hrefs("attendant").includes("/solicitacoes/nova"));
    assert.ok(!hrefs("attendant").includes("/analise"));
    assert.ok(hrefs("admin").includes("/analise"));
    assert.ok(hrefs("admin").includes("/gestao-usuarios"));
    assert.ok(!hrefs("admin").includes("/solicitacoes/nova"));
    assert.equal(menuFor("attendant").admin.length, 0);
  });
});

describe("tour guiado por perfil", () => {
  it("cada passo aponta para um item que existe no menu daquele perfil (ou para o perfil, ou para o centro)", () => {
    for (const role of ROLES) {
      for (const step of TOUR_STEPS.filter((s) => canSee(role, s.audience))) {
        if (!step.target || step.target === "perfil" || step.target === "notificacoes") continue;
        assert.ok(hrefs(role).includes(step.target), `${role}: o passo “${step.title}” aponta para ${step.target}, que não está no menu`);
      }
    }
  });
  it("o atendente não vê passos do administrador, e o administrador não vê passos do atendente", () => {
    const titles = (role: Role) => TOUR_STEPS.filter((s) => canSee(role, s.audience)).map((s) => s.title);
    assert.ok(titles("attendant").includes("Nova solicitação"));
    assert.ok(!titles("attendant").includes("Aprovar solicitações"));
    assert.ok(titles("admin").includes("Aprovar solicitações"));
    assert.ok(!titles("admin").includes("Nova solicitação"));
    assert.ok(titles("admin").includes("Gestão de usuários"));
  });
  it("cada perfil tem um só passo de boas-vindas, o primeiro, e o último é o do perfil", () => {
    for (const role of ROLES) {
      const steps = TOUR_STEPS.filter((s) => canSee(role, s.audience));
      assert.equal(steps.filter((s) => s.title.startsWith("Bem-vindo")).length, 1, role);
      assert.ok(steps[0].title.startsWith("Bem-vindo"), role);
      assert.equal(steps.at(-1)?.target, "perfil", role);
      assert.ok(steps.length >= 5, role);
    }
  });
  it("todo item de menu do perfil tem o seu passo no tour", () => {
    for (const role of ROLES) {
      const targets = new Set(TOUR_STEPS.filter((s) => canSee(role, s.audience)).map((s) => s.target));
      for (const href of hrefs(role)) assert.ok(targets.has(href), `${role}: ${href} não tem passo no tour`);
    }
  });
});

describe("central de ajuda", () => {
  it("as âncoras do tour existem na ajuda daquele perfil", () => {
    for (const role of ROLES) {
      const ids = new Set(HELP_AREAS.filter((a) => canSee(role, a.audience)).map((a) => a.id));
      for (const step of TOUR_STEPS.filter((s) => canSee(role, s.audience) && s.help))
        assert.ok(ids.has(step.help!), `${role}: âncora ${step.help}`);
    }
  });
  it("cada área tem o que faz, e as telas citadas existem no menu de quem as vê", () => {
    for (const area of HELP_AREAS) {
      assert.ok(area.does.length > 0, area.id);
      if (!area.href) continue;
      for (const role of ROLES.filter((r) => canSee(r, area.audience))) assert.ok(hrefs(role).includes(area.href), `${area.id} (${role})`);
    }
  });
  it("cada perfil tem dúvidas frequentes próprias, e os ids das áreas são únicos", () => {
    for (const role of ROLES) assert.ok(HELP_FAQ.filter((f) => canSee(role, f.audience)).length >= 5, role);
    const ids = HELP_AREAS.map((a) => a.id);
    assert.equal(new Set(ids).size, ids.length);
  });
  it("o texto da ajuda não menciona a aprovação automática nem os parceiros dela", () => {
    const all = JSON.stringify([TOUR_STEPS, HELP_AREAS, HELP_FAQ]).toLowerCase();
    for (const forbidden of ["rentalcars", "rentcars", "aprovação automática", "aprovada automaticamente", "aprovadas automaticamente"]) {
      assert.ok(!all.includes(forbidden), forbidden);
    }
  });
});
