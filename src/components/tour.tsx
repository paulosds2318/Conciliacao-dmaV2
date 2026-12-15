"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { TOUR_STEPS, canSee } from "@/lib/help-content";
import type { Role } from "@/lib/menu";

export const TOUR_EVENT = "conciliacao-dma:tour";

/** Abre o tour guiado de qualquer lugar (menu do perfil, Central de ajuda). */
export const openTour = () => window.dispatchEvent(new Event(TOUR_EVENT));

const CARD_W = 352;
const GAP = 16;
type Box = { top: number; left: number; width: number; height: number };

/**
 * Tour guiado por perfil. Cada passo destaca um item do menu (ou o perfil) e mostra o cartão ao lado; sem item visível, o cartão
 * fica no centro (no celular o menu fica recolhido). Abre só quando a pessoa pede, pelo menu do perfil ou pela Central de ajuda.
 */
export function Tour({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const steps = TOUR_STEPS.filter((item) => canSee(role, item.audience));
  const last = steps.length - 1;
  const current = steps[Math.min(step, last)];
  const target = current.target;

  useEffect(() => {
    const start = () => {
      setStep(0);
      setOpen(true);
    };
    window.addEventListener(TOUR_EVENT, start);
    return () => window.removeEventListener(TOUR_EVENT, start);
  }, []);

  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    // mede o item destacado, se estiver visível na tela
    const measure = () => {
      const element = target ? document.querySelector<HTMLElement>(`[data-tour="${target}"]`) : null;
      const rect = element?.getBoundingClientRect();
      setBox(rect && rect.width > 0 && rect.height > 0 ? { top: rect.top, left: rect.left, width: rect.width, height: rect.height } : null);
    };
    if (target) document.querySelector<HTMLElement>(`[data-tour="${target}"]`)?.scrollIntoView?.({ block: "nearest" });
    const frame = window.requestAnimationFrame(measure);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("resize", measure);
    window.addEventListener("keydown", onKey);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, step, target]);

  if (!open) return null;

  // posição do cartão: à direita do item (menu lateral); se o item está na metade direita (perfil), abaixo dele
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const card: React.CSSProperties = { width: `min(${CARD_W}px, calc(100vw - 2rem))` };
  if (!box) {
    card.left = "50%";
    card.top = "50%";
    card.transform = "translate(-50%, -50%)";
  } else if (box.left > vw / 2) {
    card.left = Math.max(16, box.left + box.width - CARD_W);
    card.top = box.top + box.height + GAP;
  } else {
    card.left = Math.min(box.left + box.width + GAP, Math.max(16, vw - CARD_W - 16));
    card.top = Math.min(Math.max(16, box.top - 12), Math.max(16, vh - 280));
  }

  return (
    <div className="tour-root" role="dialog" aria-modal="true" aria-label="Tour guiado">
      {box ? (
        <div
          aria-hidden="true"
          className="tour-spot"
          style={{ top: box.top - 4, left: box.left - 4, width: box.width + 8, height: box.height + 8 }}
        />
      ) : (
        <div aria-hidden="true" className="tour-dim" />
      )}
      <div className="tour-hit" onClick={close} aria-hidden="true" />
      <div style={card} className="tour-card">
        <div className="tour-card-top">
          <span className="tour-step-label">
            Tour · {step + 1} de {steps.length}
          </span>
          <button type="button" className="tour-close" onClick={close} aria-label="Fechar o tour">
            ✕
          </button>
        </div>
        <h2>{current.title}</h2>
        <p>{current.text}</p>
        {current.help && (
          <Link className="tour-more" href={`/ajuda#${current.help}`} onClick={close}>
            Ler na ajuda →
          </Link>
        )}
        <div className="tour-dots" aria-hidden="true">
          {steps.map((item, index) => (
            <span key={`${item.title}-${index}`} className={`tour-dot${index === step ? " active" : ""}`} />
          ))}
        </div>
        <div className="tour-actions">
          <button type="button" className="tour-skip" onClick={close}>
            {step === last ? "Fechar" : "Pular tour"}
          </button>
          <div className="tour-buttons">
            {step > 0 && (
              <button type="button" className="button secondary" onClick={() => setStep(step - 1)}>
                Voltar
              </button>
            )}
            {step < last ? (
              <button type="button" className="button primary" autoFocus onClick={() => setStep(step + 1)}>
                Próximo →
              </button>
            ) : (
              <button type="button" className="button primary" autoFocus onClick={close}>
                Concluir
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
