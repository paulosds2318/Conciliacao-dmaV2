"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { openTour } from "@/components/tour";
import { applyTheme, readTheme, type Theme } from "@/lib/theme";

const THEMES: { id: Theme; label: string; path: string }[] = [
  {
    id: "light",
    label: "Claro",
    path: "M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 8a4 4 0 100 8 4 4 0 000-8z",
  },
  { id: "dark", label: "Escuro", path: "M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z" },
];

const STROKE = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

/**
 * Perfil no cabeçalho, como no FocoJur: papel, nome e avatar com as iniciais; ao clicar abre o menu com e-mail, Central de ajuda,
 * Tour guiado (o conteúdo dos dois muda conforme o perfil de quem entrou), tema claro ou escuro e Sair.
 */
export function ProfileMenu({
  name,
  email,
  roleLabel,
  isAdmin,
  onSignOut,
}: {
  name: string;
  email: string;
  roleLabel: string;
  isAdmin: boolean;
  onSignOut: () => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<Theme>("light");
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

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

  function toggle() {
    if (!open) setTheme(readTheme());
    setOpen(!open);
  }
  function pick(next: Theme) {
    applyTheme(next);
    setTheme(next);
  }

  return (
    <div ref={box} className="profile-wrap">
      <button
        ref={trigger}
        type="button"
        className="profile-btn"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Menu do perfil"
        data-tour="perfil"
      >
        <span className="profile-btn-text">
          <span className={`profile-btn-role${isAdmin ? " admin" : ""}`}>{roleLabel}</span>
          <span className="profile-btn-name">{name}</span>
        </span>
        <span className="profile-avatar" aria-hidden="true">
          {initials(name)}
        </span>
        <svg className="profile-chevron" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" {...STROKE}>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div role="menu" className="profile-dropdown">
          <div className="profile-dropdown-head">
            <div className="profile-dropdown-name">{name}</div>
            <div className="profile-dropdown-email">{email}</div>
          </div>
          <Link href="/ajuda" role="menuitem" className="profile-item" onClick={() => setOpen(false)}>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" {...STROKE}>
              <circle cx="12" cy="12" r="9" />
              <path d="M9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1.1-1.5 2.2M12 17h.01" />
            </svg>
            Central de ajuda
          </Link>
          <button
            type="button"
            role="menuitem"
            className="profile-item"
            onClick={() => {
              setOpen(false);
              openTour();
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" {...STROKE}>
              <path d="M3 11l18-8-8 18-2-8z" />
            </svg>
            Tour guiado
          </button>
          <div className="profile-theme-label">Tema</div>
          <div className="theme-cards" role="group" aria-label="Tema">
            {THEMES.map((item) => (
              <button key={item.id} type="button" className="theme-card" onClick={() => pick(item.id)} aria-pressed={theme === item.id}>
                <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" {...STROKE}>
                  <path d={item.path} />
                </svg>
                {item.label}
              </button>
            ))}
          </div>
          <div className="profile-dropdown-foot">
            <button
              type="button"
              role="menuitem"
              className="profile-item"
              onClick={() => {
                setOpen(false);
                onSignOut();
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" {...STROKE}>
                <path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9" />
              </svg>
              Sair
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
