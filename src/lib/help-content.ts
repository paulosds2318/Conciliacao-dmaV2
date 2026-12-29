/**
 * Textos do tour guiado e da Central de ajuda, por perfil. Um só lugar para manter o que o sistema faz e o que não faz.
 * `audience`: quem enxerga (all = todos; attendant = só atendente; admin = só administrador).
 */
import type { Role } from "@/lib/menu";

export type Audience = "all" | "attendant" | "admin";
/** target: item do menu (data-tour) que o tour destaca, ou "perfil"; sem target, o cartão fica no centro. help: âncora na Central de ajuda. */
export type TourStep = { title: string; text: string; target?: string; help?: string; audience?: Audience };
export type HelpArea = { id: string; title: string; href?: string; audience?: Audience; does: string[]; doesNot?: string[] };
export type Faq = { q: string; a: string; audience?: Audience };

export const canSee = (role: Role, audience: Audience = "all") => audience === "all" || audience === role;

export const AUDIENCE_TITLE: Record<Audience, string> = {
  all: "Para todos",
  attendant: "Para o atendimento",
  admin: "Para o administrador",
};

export const TOUR_STEPS: TourStep[] = [
  {
    title: "Bem-vindo(a) ao Conciliação DMA",
    text: "Aqui você pede para considerar ou desconsiderar o DMA de um contrato. O sistema confere os documentos e o administrador aprova antes de a ação ir para o Coral. Este tour passa pelo menu em poucos passos.",
    audience: "attendant",
  },
  {
    title: "Bem-vindo(a) ao Conciliação DMA",
    text: "Aqui você aprova as solicitações do atendimento e executa ações de DMA no Coral, com o histórico de tudo o que foi feito. Este tour passa pelo menu em poucos passos.",
    audience: "admin",
  },
  {
    title: "Início",
    text: "O início reúne o resumo do seu perfil e atalhos para as telas que você mais usa.",
    target: "/",
  },
  {
    title: "Nova solicitação",
    text: "Escolha a ação, informe o número do contrato e valide no Coral. Anexe o contrato em PDF e, para desconsiderar, o voucher legível com o nome do cliente. Os arquivos são conferidos assim que anexados.",
    target: "/solicitacoes/nova",
    help: "nova-solicitacao",
    audience: "attendant",
  },
  {
    title: "Minhas solicitações",
    text: "Acompanhe cada solicitação: em análise, aguardando o administrador, devolvida ou concluída. Se for devolvida, abra, leia o motivo e use Corrigir e reabrir. Também dá para cancelar as devolvidas.",
    target: "/minhas-solicitacoes",
    help: "minhas-solicitacoes",
    audience: "attendant",
  },
  {
    title: "Aprovar solicitações",
    text: "A fila do administrador. Abra uma solicitação para ver os documentos e a comparação da IA, e aprove (a ação segue para o Coral) ou recuse com justificativa. Dá para aprovar várias de uma vez, e as devolvidas podem ser aprovadas à força ou excluídas.",
    target: "/analise",
    help: "analise",
    audience: "admin",
  },
  {
    title: "Ação manual por planilha",
    text: "Envia considerar ou desconsiderar direto ao Coral, para um contrato ou para uma planilha de até 1.000 contratos, sem voucher, análise nem aprovação. A ação é real: use com cuidado.",
    target: "/acoes-manuais",
    help: "acoes-manuais",
    audience: "admin",
  },
  {
    title: "Situação DMA",
    text: "Consulte no Coral se o contrato está considerado, desconsiderado ou sem ação, e se ele é premiável. Um contrato por vez ou uma planilha inteira. É só consulta: nada é alterado.",
    target: "/consulta-dma",
    help: "consulta-dma",
  },
  {
    title: "Painel",
    text: "Acompanhe quantas solicitações foram abertas, aprovadas e recusadas, o tempo de decisão (SLA) e o que está parado, por período, loja e atendente, com exportação do relatório.",
    target: "/painel",
    help: "painel",
    audience: "admin",
  },
  {
    title: "Gestão de usuários",
    text: "Crie contas, defina o perfil de cada pessoa (administrador ou atendente) e as lojas de cada atendente, e desative ou reative acessos. Cada alteração pede a sua confirmação. Não existe cadastro aberto: só o administrador cria acessos.",
    target: "/gestao-usuarios",
    help: "gestao-usuarios",
    audience: "admin",
  },
  {
    title: "Custos de IA",
    text: "Acompanhe quanto a IA que confere voucher e contrato está custando (em reais e dólares), quantas chamadas deram erro e quanto falta para o limite do mês. Você define o limite e é avisado no sininho em 80% e 100%.",
    target: "/custos-ia",
    help: "custos-ia",
    audience: "admin",
  },
  {
    title: "Modelos de IA",
    text: "Escolha qual modelo de IA confere voucher e contrato (e um reserva, usado se o principal falhar). O padrão é o deepseek/deepseek-v4.1-flash-1017; as trocas ficam registradas no histórico.",
    target: "/modelos-ia",
    help: "modelos-ia",
    audience: "admin",
  },
  {
    title: "Notificações",
    text: "O sininho avisa quando uma solicitação for aprovada, reprovada ou tiver problema na execução. Clique num aviso para abrir a tela e marcá-lo como lido. Os avisos lidos somem sozinhos depois de 7 dias, e os que ninguém abriu, depois de 30 dias.",
    target: "notificacoes",
    help: "notificacoes",
    audience: "attendant",
  },
  {
    title: "Notificações",
    text: "O sininho avisa quando chega uma solicitação nova para analisar, quando uma ação falha, quando uma planilha termina e quando o gasto com IA chega a 80% e 100% do limite. Clique num aviso para abrir a tela. Se outro administrador decidir a solicitação, o aviso é marcado como lido.",
    target: "notificacoes",
    help: "notificacoes",
    audience: "admin",
  },
  {
    title: "Seu perfil",
    text: "Aqui você troca o tema (claro ou escuro), abre a Central de ajuda, refaz este tour e sai do sistema (antes de sair, o sistema pede a sua confirmação). Por segurança, a sessão encerra sozinha depois de 30 minutos sem atividade.",
    target: "perfil",
    help: "sessao",
  },
];

export const HELP_AREAS: HelpArea[] = [
  {
    id: "nova-solicitacao",
    title: "Nova solicitação",
    href: "/solicitacoes/nova",
    audience: "attendant",
    does: [
      "Cria o pedido de considerar ou desconsiderar o DMA de um contrato validado no Coral.",
      "Exige o contrato em PDF, no modelo padrão da Foco. Para desconsiderar, exige também o voucher (PDF ou imagem, legível e com o nome do cliente).",
      "Quando o cliente abre mão da proteção da Foco e segue com a proteção do cartão de crédito, escolha “Desconsiderar (Proteção do cartão de crédito)”: nesse caso basta anexar o contrato, que precisa trazer a caução exigida. A solicitação sempre passa pela aprovação do administrador.",
      "Confere os arquivos assim que são anexados e avisa o que está errado, sem precisar enviar.",
      "Faz a análise documental automática (pode levar até 2 minutos) e envia a solicitação ao administrador, ou a devolve com os motivos.",
    ],
    doesNot: [
      "Não envia nada ao Coral: a ação só acontece depois que o administrador aprova.",
      "Não aceita contrato fora do modelo padrão, contrato no campo do voucher nem o mesmo arquivo nos dois campos.",
      "Não permite abrir solicitação para contrato de uma loja que não é sua.",
    ],
  },
  {
    id: "minhas-solicitacoes",
    title: "Minhas solicitações",
    href: "/minhas-solicitacoes",
    audience: "attendant",
    does: [
      "Lista as suas solicitações com o status de cada uma.",
      "Nas devolvidas, mostra os motivos e permite Corrigir e reabrir, com novos documentos e um motivo.",
      "Permite editar a ação e as observações, e cancelar solicitações devolvidas.",
    ],
    doesNot: ["Não mostra solicitações de outros atendentes.", "Não permite alterar uma solicitação que já está com o administrador."],
  },
  {
    id: "analise",
    title: "Aprovar solicitações",
    href: "/analise",
    audience: "admin",
    does: [
      "Organiza a fila em abas: Pendentes, Aprovadas, Devolvidas e canceladas e Acompanhamento geral.",
      "Aprova (a ação segue para o Coral) ou recusa com justificativa.",
      "Aprova em lote até 100 solicitações. O lote para se o Coral falhar duas vezes seguidas.",
      "Aprova à força uma solicitação recusada, com justificativa de no mínimo 10 caracteres.",
      "Exclui solicitações devolvidas: elas ficam arquivadas no Acompanhamento geral, com o motivo e o autor.",
    ],
    doesNot: [
      "Não apaga nada: excluir arquiva, e documentos e histórico continuam guardados.",
      "Não desfaz uma ação já aplicada no Coral.",
      "Uma aprovação recusada pelo Coral não volta para a fila: confira o contrato no Coral antes de tentar de novo.",
    ],
  },
  {
    id: "acoes-manuais",
    title: "Ação manual por planilha",
    href: "/acoes-manuais",
    audience: "admin",
    does: [
      "Envia considerar ou desconsiderar direto ao Coral, para um contrato ou para uma planilha (.xlsx ou .csv, até 1.000 contratos).",
      "Mostra o andamento e o resultado de cada contrato, e permite pausar, cancelar, tentar de novo as falhas e baixar o resultado.",
    ],
    doesNot: [
      "Não pede voucher, análise nem aprovação: a ação é real e imediata.",
      "Não repete sozinha um resultado incerto: o Coral pode já ter aplicado a ação, e o reenvio exige confirmação.",
    ],
  },
  {
    id: "consulta-dma",
    title: "Situação DMA",
    href: "/consulta-dma",
    does: [
      "Consulta no Coral a situação de DMA do contrato: Considerar DMA, Desconsiderar DMA ou Sem ação de DMA (padrão).",
      "Mostra se o contrato é premiável: Sim, Não, ou Sim com a observação “necessário voucher para exclusão”.",
      "Aceita um contrato ou uma planilha (.xlsx ou .csv) e permite baixar o resultado em CSV.",
    ],
    doesNot: [
      "Não altera nada no Coral: é só consulta.",
      "Atendentes só consultam contratos das lojas a que têm acesso.",
      "Quando o Coral não informa um dado, mostra um traço (—) em vez de inventar um valor.",
    ],
  },
  {
    id: "painel",
    title: "Painel",
    href: "/painel",
    audience: "admin",
    does: [
      "Mostra solicitações abertas, aprovadas, recusadas e aguardando, com a comparação com o período anterior.",
      "Mostra o SLA: o tempo entre a solicitação chegar à fila e a decisão do administrador.",
      "Filtra por período, loja, atendente, ação, situação e parceiro, e exporta o relatório.",
    ],
    doesNot: [
      "Não altera solicitações: é só acompanhamento.",
      "Não conta no SLA o que está fora do expediente (seg a sex, 8h às 18h) nem os feriados.",
    ],
  },
  {
    id: "gestao-usuarios",
    title: "Gestão de usuários",
    href: "/gestao-usuarios",
    audience: "admin",
    does: [
      "Cria contas de usuário.",
      "Define o perfil de cada pessoa (administrador ou atendente) e as lojas de cada atendente. Administradores têm acesso a todas as lojas.",
      "Desativa e reativa o acesso de uma pessoa, sempre com confirmação.",
    ],
    doesNot: ["Não permite que a própria pessoa crie conta: só o administrador cria acessos."],
  },
  {
    id: "custos-ia",
    title: "Custos de IA",
    href: "/custos-ia",
    audience: "admin",
    does: [
      "Mostra o custo da IA por período (hoje, 7 dias, mês, mês anterior ou datas à sua escolha), em reais ou dólares, com tokens, tempo de resposta e taxa de erro por modelo.",
      "Lista as últimas chamadas com o resultado e o motivo dos erros, para monitorar a análise de documentos.",
      "Permite definir o limite mensal (você é avisado no sininho em 80% e 100%) e fixar a cotação do dólar; sem cotação fixada vale a PTAX do Banco Central.",
      "Exporta as chamadas do período em CSV.",
    ],
    doesNot: ["Não decide solicitações: a IA só apoia a conferência e a decisão continua sendo do administrador."],
  },
  {
    id: "modelos-ia",
    title: "Modelos de IA",
    href: "/modelos-ia",
    audience: "admin",
    does: [
      "Mostra o modelo que confere voucher e contrato, o reserva, o preço por 1 milhão de tokens e se o modelo lê PDF e imagem.",
      "Troca o modelo principal e o reserva; a troca vale para as próximas análises e fica no histórico, com quem trocou e quando.",
      "Sincroniza a lista de modelos disponíveis no OpenRouter.",
    ],
    doesNot: ["Não refaz análises já feitas: para isso use “Reanalisar” na solicitação."],
  },
  {
    id: "notificacoes",
    title: "Notificações",
    does: [
      "Mostra no sininho, no canto direito do topo, os avisos que são seus: o atendente recebe o resultado das solicitações; o administrador recebe as solicitações novas, falhas, planilhas concluídas e alertas de custo da IA.",
      "Ao clicar num aviso, abre a tela certa e o marca como lido. Também dá para marcar todos como lidos ou limpar os já lidos (com confirmação).",
      "Apaga sozinho os avisos lidos há mais de 7 dias e os não lidos com mais de 30 dias.",
    ],
    doesNot: ["Não envia e-mail: os avisos aparecem só dentro do sistema."],
  },
  {
    id: "sessao",
    title: "Sessão e histórico",
    does: [
      "Encerra a sessão depois de 30 minutos sem atividade, e você entra de novo.",
      "Guarda o histórico de cada solicitação: quem fez o quê e quando.",
      "Permite trocar entre o tema claro e o escuro no menu do perfil.",
      "Pede confirmação antes de sair da conta e antes de qualquer ação que altera dados.",
    ],
    doesNot: ["Não mostra dados de lojas fora do seu acesso."],
  },
];

export const HELP_FAQ: Faq[] = [
  {
    q: "Por que o sistema abre um pop-up pedindo confirmação?",
    a: "Antes de sair da conta e de qualquer ação importante ou que não dá para desfazer (enviar ou aprovar solicitações, aprovar em lote, enviar planilha ao Coral, cancelar, excluir, desativar acesso, trocar modelo de IA), o sistema pergunta se você tem certeza. Leia o aviso e clique em Confirmar para seguir ou em Voltar para desistir: nada é feito antes da sua confirmação. Botões comuns de salvar e as consultas não pedem confirmação.",
  },
  {
    q: "O que significa “Premiável: Sim, necessário voucher para exclusão”?",
    a: "O contrato é premiável, mas, para desconsiderar o DMA dele, o Coral exige o voucher. O sistema mostra o que o Coral informa para o contrato.",
  },
  {
    q: "O cliente ficou com a proteção do cartão de crédito. Qual ação escolho?",
    a: "Escolha “Desconsiderar (Proteção do cartão de crédito)” e anexe somente o contrato, que precisa trazer a caução exigida nesse caso. Não precisa de voucher. O administrador sempre analisa e aprova antes de a ação ir para o Coral.",
    audience: "attendant",
  },
  {
    q: "A solicitação de proteção do cartão de crédito mostra um alerta sobre a caução. O que fazer?",
    a: "O alerta aparece na análise do contrato e significa que a caução exigida não foi encontrada nele. Confira o contrato: se a caução estiver lá, aprove; se não estiver, recuse com a justificativa para o atendente corrigir.",
    audience: "admin",
  },
  {
    q: "O que é “Sem ação de DMA (padrão)”?",
    a: "O contrato não está considerado nem desconsiderado no Coral: não recebeu ação de DMA.",
  },
  {
    q: "Por que a consulta mostra um traço (—) ou “Situação não identificada”?",
    a: "O Coral não devolveu esse dado para o contrato. O sistema não inventa valor. Se acontecer com vários contratos, avise o administrador.",
  },
  {
    q: "Por que fui desconectado do sistema?",
    a: "A sessão encerra sozinha depois de 30 minutos sem atividade, por segurança. Entre de novo e continue.",
  },
  {
    q: "Por que minha solicitação foi recusada automaticamente?",
    a: "A análise documental encontrou um problema nos documentos: contrato fora do modelo padrão, nome, CPF ou código da reserva ausentes ou diferentes entre voucher e contrato, ou número do contrato diferente do validado no Coral. Os motivos aparecem na própria solicitação. Corrija os documentos e use Corrigir e reabrir.",
    audience: "attendant",
  },
  {
    q: "Posso desconsiderar o DMA sem voucher?",
    a: "Depende da ação. Desconsiderar DMA exige voucher e contrato. Considerar DMA e Desconsiderar (Proteção do cartão de crédito) exigem somente o contrato.",
    audience: "attendant",
  },
  {
    q: "O voucher e o contrato vieram juntos no mesmo PDF. E agora?",
    a: "Separe em dois arquivos e anexe cada um no seu campo. O sistema não aceita o mesmo arquivo nos dois campos.",
    audience: "attendant",
  },
  {
    q: "Como corrijo uma solicitação devolvida?",
    a: "Abra a solicitação em Minhas solicitações, leia os motivos, informe o que está corrigindo, anexe os documentos certos e use Corrigir e reabrir. O histórico é mantido.",
    audience: "attendant",
  },
  {
    q: "O que faço quando o Coral recusa a ação depois de eu aprovar?",
    a: "A solicitação fica como “Falha ao executar ação no Coral” e não volta para a fila. Confira o contrato no Coral e, se a ação ainda for necessária, faça-a em Ação manual por planilha.",
    audience: "admin",
  },
  {
    q: "E quando o resultado da ação não é confirmado?",
    a: "O Coral pode já ter aplicado a ação. Confira o contrato no Coral e registre o que encontrou no quadro da própria solicitação. Não aprove de novo antes de conferir.",
    audience: "admin",
  },
  {
    q: "Qual a diferença entre aprovar e aprovar mesmo assim?",
    a: "“Aprovar mesmo assim” vale para solicitações recusadas: executa a ação no Coral com uma justificativa (mínimo de 10 caracteres), que fica registrada no histórico.",
    audience: "admin",
  },
  {
    q: "Excluir uma solicitação devolvida apaga tudo?",
    a: "Não. Ela vira “Arquivada” e continua no Acompanhamento geral, com os documentos, o motivo da exclusão e quem excluiu.",
    audience: "admin",
  },
];
