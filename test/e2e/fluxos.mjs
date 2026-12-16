// Fluxos de tela: conferência de anexos, aprovação com redirecionamento e aviso, erro de aprovação e aprovação forçada.
import { login } from "./lib/cdp.mjs";

export async function runFlows({ page, base, docs, password, report }) {
  const { check } = report;
  const path = (name) => `${docs}/${name}`;
  const fieldError = (n) =>
    page.evaluate(`document.querySelectorAll(".attachment-field")[${n}]?.querySelector(".error-notice")?.innerText ?? ""`);
  const fieldFile = (n) =>
    page.evaluate(`document.querySelectorAll(".attachment-field")[${n}]?.querySelector(".attachment-selected span")?.innerText ?? ""`);
  const waitError = (n) => page.waitFor(`document.querySelectorAll(".attachment-field")[${n}]?.querySelector(".error-notice")`, 15000);
  const waitFile = (n) =>
    page.waitFor(`document.querySelectorAll(".attachment-field")[${n}]?.querySelector(".attachment-selected")`, 15000);

  // ===== A. Conferência dos anexos ao escolher o arquivo (atendente) =====
  check("login do atendente", (await login(page, base, "teste.atendente@local.test", password)) === 200);
  await page.navigate(`${base}/solicitacoes/nova`);
  const notice = await page.text("main");
  check(
    "aviso do formulário: sem a frase da aprovação automática",
    !notice.includes("Rentalcars") && !notice.includes("aprovados automaticamente"),
  );
  check("aviso do formulário: legível e nome do cliente", notice.includes("O voucher precisa estar legível e mostrar o nome do cliente."));
  // Proteção do cartão de crédito: só o contrato é pedido (sem voucher), e o valor da caução não aparece na tela.
  await page.setValue('select[name="actionType"]', "DESCONSIDERAR_DMA_CARTAO");
  await page.sleep(500);
  check(
    "proteção do cartão: pede só o contrato, sem campo de voucher",
    (await page.evaluate(`!document.querySelector('input[name="voucher"]') && !!document.querySelector('input[name="contract"]')`)) === true,
  );
  check("proteção do cartão: a tela não cita o valor da caução", !(await page.text("main")).includes("15.000"));
  await page.setValue('select[name="actionType"]', "DESCONSIDERAR_DMA");
  await page.sleep(500);

  await page.setFile('input[name="contract"]', path("contrato-fora-do-modelo.pdf"));
  await waitError(1);
  const outOfModel = await fieldError(1);
  check("contrato fora do modelo: mensagem abaixo do campo", outOfModel.includes("não está no modelo padrão da Foco"), outOfModel);
  check("contrato fora do modelo: arquivo descartado", (await fieldFile(1)) === "");

  await page.setFile('input[name="contract"]', path("contrato-padrao.pdf"));
  await waitFile(1);
  check("contrato no modelo padrão: aceito, sem erro", (await fieldFile(1)) === "contrato-padrao.pdf" && (await fieldError(1)) === "");

  await page.setFile('input[name="voucher"]', path("contrato-padrao.pdf"));
  await waitError(0);
  const contractAsVoucher = await fieldError(0);
  check(
    "contrato no campo do voucher: recusado com mensagem",
    /mesmo arquivo|é um contrato de locação/.test(contractAsVoucher),
    contractAsVoucher,
  );
  check("contrato no campo do voucher: arquivo descartado", (await fieldFile(0)) === "");

  await page.setFile('input[name="voucher"]', path("voucher.pdf"));
  await waitFile(0);
  check("voucher de verdade: aceito", (await fieldFile(0)) === "voucher.pdf" && (await fieldError(0)) === "");

  await page.click("Remover anexo");
  await page.sleep(500);
  await page.click("Remover anexo", 'document.querySelector("[role=dialog]")');
  await page.sleep(800);
  check("remover anexo: sem a linha “Removido após confirmação”", !(await page.text("main")).includes("Removido após confirmação"));

  // ===== B. Aprovação individual: redirecionamento e aviso (admin) =====
  check("login do administrador", (await login(page, base, "teste.admin@local.test", password)) === 200);
  await page.navigate(`${base}/solicitacoes/q1`);
  await page.click("Validar e executar ação");
  await page.sleep(700);
  const dialog = await page.text('[role="dialog"]');
  check("diálogo de aprovar: texto novo", dialog.includes("Ao concluir, você volta para a tela de aprovações."), dialog);
  await page.click("Aprovar e executar", 'document.querySelector("[role=dialog]")');
  check("aprovação concluída: volta para a tela de aprovações", await page.waitFor(`location.pathname === "/analise"`, 30000));
  await page.sleep(1500);
  const flash = await page.text("main");
  check(
    "fila mostra o aviso com contrato e ação",
    flash.includes("Solicitação FOR710001-26 (Desconsiderar DMA) aprovada e concluída no Coral."),
    flash.slice(0, 160),
  );

  // ===== C. Aprovação com erro: fica na tela e mostra o motivo =====
  await page.navigate(`${base}/solicitacoes/q2`);
  await page.click("Validar e executar ação");
  await page.sleep(700);
  await page.click("Aprovar e executar", 'document.querySelector("[role=dialog]")');
  await page.sleep(2500);
  check("aprovação com erro: continua na tela da solicitação", (await page.evaluate("location.pathname")) === "/solicitacoes/q2");
  check("aprovação com erro: mostra o motivo", (await page.text("main")).includes("identificador interno"));

  // ===== D. Aprovação forçada: redirecionamento e aviso =====
  await page.navigate(`${base}/solicitacoes/q3`);
  await page.click("Aprovar mesmo assim");
  await page.sleep(700);
  await page.setValue("[role=dialog] textarea", "Conferido com a cliente por telefone; dados corretos.");
  const forceDialog = await page.text('[role="dialog"]');
  check(
    "diálogo da aprovação forçada: texto novo",
    forceDialog.includes("mesmo com a recusa. Ao concluir, você volta para a tela de aprovações."),
    forceDialog,
  );
  await page.click("Aprovar mesmo assim", 'document.querySelector("[role=dialog]")');
  check("aprovação forçada concluída: volta para a tela de aprovações", await page.waitFor(`location.pathname === "/analise"`, 30000));
  await page.sleep(1500);
  const flash2 = await page.text("main");
  check(
    "fila mostra o aviso da aprovação forçada",
    flash2.includes("Solicitação FOR710003-26 (Desconsiderar DMA) aprovada por aprovação forçada e concluída no Coral."),
    flash2.slice(0, 170),
  );

  // ===== E. Excluir uma solicitação devolvida: sai da lista e fica arquivada no histórico =====
  await page.navigate(`${base}/analise?aba=devolvidas`);
  const returnedText = await page.text("main");
  check(
    "devolvidas: a solicitação recusada aparece com o botão Excluir",
    returnedText.includes("FOR710004-26") && (await page.evaluate(`!!document.querySelector('button[aria-label="Excluir FOR710004-26"]')`)),
  );
  await page.evaluate(`document.querySelector('button[aria-label="Excluir FOR710004-26"]').click()`);
  await page.sleep(700);
  const archiveDialog = await page.text('[role="dialog"]');
  check(
    "excluir: o diálogo explica que fica arquivada no histórico e pede o motivo",
    archiveDialog.includes("Excluir solicitação?") &&
      archiveDialog.includes("arquivada no histórico") &&
      archiveDialog.toLowerCase().includes("motivo da exclusão"),
    archiveDialog,
  );
  await page.setValue("[role=dialog] textarea", "Solicitação duplicada, o atendente não vai corrigir.");
  await page.click("Excluir e arquivar", 'document.querySelector("[role=dialog]")');
  check(
    "excluir: sai da lista de devolvidas",
    await page.waitFor(
      `!document.body.innerText.includes("FOR710004-26") || document.body.innerText.includes("excluída e arquivada")`,
      20000,
    ),
  );
  await page.sleep(800);
  const afterArchive = await page.text("main");
  check(
    "excluir: mensagem de confirmação e a linha some da lista",
    afterArchive.includes("Solicitação FOR710004-26 excluída e arquivada no histórico") &&
      !(await page.evaluate(`!!document.querySelector('button[aria-label="Excluir FOR710004-26"]')`)),
    afterArchive.slice(0, 200),
  );
  await page.navigate(`${base}/analise?aba=geral`);
  await page.sleep(1500);
  const history = await page.text("main");
  check(
    "histórico (acompanhamento geral): a solicitação continua lá como Arquivada",
    history.includes("FOR710004-26") && history.includes("Arquivada"),
    history.slice(0, 200),
  );
  await page.navigate(`${base}/solicitacoes/q4`);
  const archivedDetail = await page.text("main");
  check(
    "detalhe da arquivada: mostra quem, quando e o motivo",
    archivedDetail.includes("excluída das devolvidas e está arquivada no histórico") &&
      archivedDetail.includes("Motivo: Solicitação duplicada"),
    archivedDetail.slice(0, 220),
  );
  check(
    "detalhe da arquivada: sem painéis de ação (forçar aprovação, corrigir)",
    !archivedDetail.includes("Aprovar mesmo assim") && !archivedDetail.includes("Corrigir e reabrir"),
  );

  // ===== E. Sininho: avisos de quem aprova e de quem abriu =====
  // O administrador acabou de aprovar q1 e q3: as aprovações avisam o atendente. (O aviso de solicitação nova depende da análise
  // da IA, que o ambiente de teste não executa; o administrador só confere que o sininho abre.)
  await page.navigate(`${base}/`);
  await page.evaluate(`document.querySelector(".bell-btn").click()`);
  await page.sleep(600);
  check("sininho do administrador: abre o painel de notificações", (await page.text(".bell-panel")).includes("Notificações"));

  check("login do atendente (sininho)", (await login(page, base, "teste.atendente@local.test", password)) === 200);
  await page.navigate(`${base}/`);
  await page.waitFor(`!!document.querySelector(".bell-badge")`, 15000);
  const badge = await page.evaluate(`document.querySelector(".bell-badge")?.innerText ?? ""`);
  check("sininho do atendente: contador de não lidas", Number(badge) >= 2, badge);
  await page.evaluate(`document.querySelector(".bell-btn").click()`);
  await page.sleep(600);
  const attendantBell = await page.text(".bell-panel");
  check(
    "sininho do atendente: aprovações avisadas",
    attendantBell.includes("Solicitação aprovada") && attendantBell.includes("FOR710001-26") && attendantBell.includes("FOR710003-26"),
    attendantBell.slice(0, 300),
  );
  await page.evaluate(`[...document.querySelectorAll(".bell-item")].find((b) => b.textContent.includes("Solicitação aprovada")).click()`);
  check("clicar no aviso abre as minhas solicitações", await page.waitFor(`location.pathname === "/minhas-solicitacoes"`, 15000));
  await page.sleep(1200);
  const after = await page.evaluate(`document.querySelector(".bell-badge")?.innerText ?? "0"`);
  check("clicar no aviso marca como lido", Number(after) === Number(badge) - 1, `${badge} -> ${after}`);

  // ===== F. Saudação, assinatura da DUO e confirmação ao sair =====
  await page.navigate(`${base}/`);
  const heading = await page.text("main h1");
  check("início: saudação com o nome da pessoa", /^(Bom dia|Boa tarde|Boa noite), \S+/.test(heading), heading);
  check("início: data por extenso abaixo da saudação", /(segunda|terça|quarta|quinta|sexta)-feira|sábado|domingo/.test(await page.text(".greeting-date")));
  check("rodapé do menu: Conciliação — Gestão de ações DMA", (await page.text(".duo-credit")).includes("Gestão de ações DMA"));
  await page.evaluate(`document.querySelector(".profile-btn").click()`);
  await page.sleep(300);
  await page.click("Sair", 'document.querySelector(".profile-dropdown")');
  await page.sleep(600);
  check("sair: pede confirmação antes", (await page.text('[role="dialog"]')).includes("Sair da conta?"));
  await page.click("Voltar", 'document.querySelector("[role=dialog]")');
  await page.sleep(500);
  check("sair: cancelar mantém a sessão", (await page.evaluate("location.pathname")) === "/");
  await page.evaluate(`document.querySelector(".profile-btn").click()`);
  await page.sleep(300);
  await page.click("Sair", 'document.querySelector(".profile-dropdown")');
  await page.sleep(600);
  await page.click("Sair", 'document.querySelector("[role=dialog]")');
  check("sair: confirmar volta para o login", await page.waitFor(`location.pathname === "/login"`, 15000));
  check("login: assinatura DUO Technology · Grupo Foco", (await page.text(".login-panel-foot")).toLowerCase().includes("duo technology · grupo foco"));
}
