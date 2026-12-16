"use client";
import { useRouter } from "next/navigation";
import { useConfirmation } from "@/components/confirmation-provider";
import { useEffect, useRef, useState } from "react";

type Item = { id: string; kind: string; title: string; message: string; href: string | null; readAt: string | null; createdAt: string };

const POLL_MS = 30_000;
const STROKE = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const when = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/**
 * Sininho do cabeçalho: avisos de solicitação nova (para quem aprova), de aprovação ou reprovação (para quem abriu) e de ações
 * concluídas. Consulta o servidor a cada 30 segundos e ao voltar para a aba; clicar num aviso o marca como lido e abre a tela.
 */
export function NotificationBell() {
  const router = useRouter();
  const confirm = useConfirmation();
  const [items, setItems] = useState<Item[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  async function load() {
    try {
      const response = await fetch("/api/notifications", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { items: Item[]; unread: number };
      setItems(data.items);
      setUnread(data.unread);
    } catch {
      /* sem rede: tenta de novo no próximo ciclo */
    }
  }

  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const outside = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  async function markRead(ids?: string[]) {
    await fetch("/api/notifications/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(ids ? { ids } : {}),
    }).catch(() => undefined);
    void load();
  }

  async function clearRead() {
    const confirmed = await confirm({
      title: "Limpar notificações lidas?",
      description: "As notificações já lidas serão apagadas da sua lista. Essa ação não pode ser desfeita.",
      confirmLabel: "Limpar lidas",
      danger: true,
    });
    if (!confirmed) return;
    await fetch("/api/notifications/clear", { method: "POST" }).catch(() => undefined);
    void load();
  }

  function openItem(item: Item) {
    setOpen(false);
    if (!item.readAt) void markRead([item.id]);
    if (item.href) router.push(item.href);
  }

  return (
    <div ref={box} className="bell-wrap">
      <button
        ref={trigger}
        type="button"
        className="bell-btn"
        aria-expanded={open}
        aria-haspopup="true"
        data-tour="notificacoes"
        aria-label={unread ? `Notificações: ${unread} não lidas` : "Notificações"}
        onClick={() => {
          if (!open) void load();
          setOpen(!open);
        }}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" {...STROKE}>
          <path d="M6 9a6 6 0 1112 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9zM10 20a2 2 0 004 0" />
        </svg>
        {unread > 0 && (
          <span className="bell-badge" aria-hidden="true">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="bell-panel" role="region" aria-label="Notificações">
          <div className="bell-head">
            <strong>Notificações</strong>
            <span className="bell-actions">
              {unread > 0 && (
                <button type="button" className="bell-readall" onClick={() => void markRead()}>
                  Marcar todas como lidas
                </button>
              )}
              {items.some((item) => item.readAt) && (
                <button type="button" className="bell-readall" onClick={() => void clearRead()}>
                  Limpar lidas
                </button>
              )}
            </span>
          </div>
          {items.length === 0 ? (
            <p className="bell-empty">Nenhuma notificação por enquanto.</p>
          ) : (
            <ul className="bell-list">
              {items.map((item) => (
                <li key={item.id}>
                  <button type="button" className={`bell-item${item.readAt ? "" : " unread"}`} onClick={() => openItem(item)}>
                    <span className="bell-dot" aria-hidden="true" />
                    <span className="bell-item-body">
                      <span className="bell-item-title">
                        {item.readAt ? "" : <span className="sr-only">Não lida: </span>}
                        {item.title}
                      </span>
                      <span className="bell-item-text">{item.message}</span>
                      <span className="bell-item-time">{when(item.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
