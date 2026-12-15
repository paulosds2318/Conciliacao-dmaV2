/** Itens do menu lateral por perfil. Um só lugar: o menu, o tour guiado e os testes usam esta lista. */
export type Role = "admin" | "attendant";
export type MenuItem = { href: string; label: string };

const HOME: MenuItem = { href: "/", label: "Início" };

/** Itens principais e, separados, os do grupo "Administração" (só administrador). */
export function menuFor(role: Role): { main: MenuItem[]; admin: MenuItem[] } {
  if (role === "admin") {
    return {
      main: [
        HOME,
        { href: "/analise", label: "Aprovar solicitações" },
        { href: "/acoes-manuais", label: "Ação manual por planilha" },
        { href: "/consulta-dma", label: "Situação DMA" },
        { href: "/painel", label: "Painel" },
      ],
      admin: [
        { href: "/gestao-usuarios", label: "Gestão de usuários" },
        { href: "/custos-ia", label: "Custos de IA" },
        { href: "/modelos-ia", label: "Modelos de IA" },
      ],
    };
  }
  return {
    main: [
      HOME,
      { href: "/solicitacoes/nova", label: "Nova solicitação" },
      { href: "/minhas-solicitacoes", label: "Minhas solicitações" },
      { href: "/consulta-dma", label: "Situação DMA" },
    ],
    admin: [],
  };
}

export const roleOf = (stored: string | undefined): Role => (stored === "admin" ? "admin" : "attendant");
