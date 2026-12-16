"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BrandSymbol, BrandWordmark } from "@/components/brand-logo";
import { useConfirmation } from "@/components/confirmation-provider";
import { NotificationBell } from "@/components/notification-bell";
import { ProfileMenu } from "@/components/profile-menu";
import { Tour } from "@/components/tour";
import { signOut, useSession } from "@/lib/auth-client";
import { menuFor, roleOf, type MenuItem } from "@/lib/menu";
import { personName } from "@/lib/person-name";

/** Ícones de linha do menu (os mesmos traços do menu do FocoJur). */
const ICON: Record<string, string> = {
  "/": "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10",
  "/solicitacoes/nova": "M12 5v14M5 12h14",
  "/minhas-solicitacoes": "M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2",
  "/consulta-dma": "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z",
  "/analise": "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4",
  "/acoes-manuais": "M12 4v11M7 10l5 5 5-5M5 20h14",
  "/gestao-usuarios": "M16 19v-1a4 4 0 00-4-4H8a4 4 0 00-4 4v1M10 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM20 19v-1a4 4 0 00-3-3.9",
  "/custos-ia": "M12 3v18M16.5 7.5C16 6 14.3 5 12 5 9.5 5 8 6.1 8 7.8c0 3.6 8.5 1.9 8.5 6.4 0 1.9-1.7 3-4.5 3-2.6 0-4.3-1-4.8-2.7",
  "/modelos-ia": "M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z",
  "/painel": "M4 20V10M10 20V4M16 20v-7M22 20H2",
  "/ajuda":
    "M12 21a9 9 0 100-18 9 9 0 000 18zM12 15a3 3 0 100-6 3 3 0 000 6zM5.6 5.6l3.2 3.2M15.2 15.2l3.2 3.2M18.4 5.6l-3.2 3.2M8.8 15.2l-3.2 3.2",
  "/login": "M15 3h4v18h-4M10 8l4 4-4 4M14 12H3",
};

const MENU_KEY = "conciliacao-dma-menu";

function MenuIcon({ href }: { href: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICON[href] ?? "M5 12h14"} />
    </svg>
  );
}

/** "Recolher menu": troca entre o menu completo e a faixa só de ícones. A escolha vale só enquanto a aba estiver aberta. */
function CollapseButton() {
  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(MENU_KEY);
      if (saved === "collapsed" || saved === "open") document.documentElement.dataset.menu = saved;
    } catch {
      /* sem armazenamento: o menu começa aberto */
    }
  }, []);
  function toggle() {
    const collapsed = document.documentElement.dataset.menu !== "collapsed";
    document.documentElement.dataset.menu = collapsed ? "collapsed" : "open";
    try {
      window.sessionStorage.setItem(MENU_KEY, collapsed ? "collapsed" : "open");
    } catch {
      /* vale só nesta tela */
    }
  }
  return (
    <button
      type="button"
      className="menu-foot-btn"
      onClick={toggle}
      title="Recolher ou expandir o menu"
      aria-label="Recolher ou expandir o menu"
    >
      <svg
        className="menu-chevron"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M9 4v16M15 9l-3 3 3 3" />
      </svg>
      <span className="menu-label">Recolher menu</span>
    </button>
  );
}

/**
 * Casco das telas, no padrão do FocoJur: menu lateral à esquerda (marca, links com ícone e grupo "Administração"), cabeçalho fixo
 * com o menu do perfil, e o conteúdo ao lado. O login não usa o casco: tem o próprio painel dividido.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const confirm = useConfirmation();
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();
  // O menu do celular abre por tela: ao trocar de página ele volta a fechar sem precisar de efeito.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;

  if (pathname.startsWith("/login")) return <>{children}</>;

  const user = session.data?.user;
  const storedRole = (user as { role?: string } | undefined)?.role;
  const isAdmin = storedRole === "admin";
  const loggedIn = !!session.data;

  const role = roleOf(storedRole);
  const { main: roleMain, admin: roleAdmin } = menuFor(role);
  const main: MenuItem[] = !loggedIn ? (session.isPending ? [] : [{ href: "/login", label: "Entrar" }]) : roleMain;
  const admin: MenuItem[] = loggedIn ? roleAdmin : [];
  // O item ativo é o de href mais longo que casa com a rota (o início só vale na rota exata).
  const active = [...main, ...admin]
    .filter((item) => (item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(`${item.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const renderLinks = (items: MenuItem[]) =>
    items.map((item) => (
      <Link
        key={item.href}
        href={item.href}
        className="menu-link"
        data-tour={item.href}
        title={item.label}
        aria-current={active === item.href ? "page" : undefined}
      >
        <MenuIcon href={item.href} />
        <span className="menu-label">{item.label}</span>
      </Link>
    ));

  const roleLabel = isAdmin ? "PERFIL ADMINISTRADOR" : "PERFIL ATENDENTE";
  return (
    <div className="app-shell">
      <nav className={`menu-nav${open ? " open" : ""}`} aria-label="Menu principal">
        <Link href="/" className="menu-brand" title="Conciliação DMA">
          <BrandSymbol />
          <BrandWordmark />
        </Link>
        <button
          type="button"
          className="button secondary menu-toggle-mobile"
          aria-expanded={open}
          aria-controls="menu-lista"
          onClick={() => setOpenOn(open ? null : pathname)}
        >
          <span aria-hidden="true">{open ? "✕" : "☰"}</span> {open ? "Fechar menu" : "Menu"}
        </button>
        <div id="menu-lista" className="menu-list">
          <div className="menu-scroll">
            {renderLinks(main)}
            {admin.length > 0 && (
              <>
                <div className="menu-group">Administração</div>
                {renderLinks(admin)}
              </>
            )}
          </div>
          <div className="menu-foot">
            <p className="duo-credit">
              <strong>Conciliação</strong> <em>DMA</em> <span>— Gestão de ações</span>
            </p>
            {loggedIn && (
              <Link
                href="/ajuda"
                className="menu-foot-btn"
                title="Central de ajuda"
                aria-current={pathname === "/ajuda" ? "page" : undefined}
              >
                <MenuIcon href="/ajuda" />
                <span className="menu-label">Ajuda</span>
              </Link>
            )}
            <CollapseButton />
          </div>
        </div>
      </nav>
      <div className="app-main">
        <header className="app-header">
          <div className="app-header-label">Conciliação de ações DMA</div>
          <div className="app-header-right">
            {loggedIn && (
              <ProfileMenu
                name={personName(user?.name, user?.email)}
                email={user?.email ?? ""}
                roleLabel={roleLabel}
                isAdmin={isAdmin}
                onSignOut={async () => {
                  const confirmed = await confirm({
                    title: "Sair da conta?",
                    description: "Você será desconectado e precisará entrar novamente para continuar.",
                    confirmLabel: "Sair",
                  });
                  if (!confirmed) return;
                  await signOut({
                    fetchOptions: {
                      onSuccess: () => {
                        router.replace("/login");
                        router.refresh();
                      },
                    },
                  });
                }}
              />
            )}
            {loggedIn && <NotificationBell />}
          </div>
        </header>
        <div className="app-content">{children}</div>
        {loggedIn && <Tour role={role} />}
      </div>
    </div>
  );
}
