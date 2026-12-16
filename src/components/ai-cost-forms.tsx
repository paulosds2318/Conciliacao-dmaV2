"use client";
import { useRouter } from "next/navigation";
import { useConfirmation } from "@/components/confirmation-provider";
import { FormEvent, useState } from "react";

/** Formulário pequeno que grava um valor (limite do mês ou cotação) e recarrega a tela. */
function ValueForm({
  endpoint,
  field,
  label,
  placeholder,
  initial,
  submit,
  confirmTitle,
  confirmText,
}: {
  endpoint: string;
  field: string;
  label: string;
  placeholder: string;
  initial: string;
  submit: string;
  confirmTitle: string;
  confirmText: string;
}) {
  const router = useRouter();
  const confirm = useConfirmation();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!(await confirm({ title: confirmTitle, description: confirmText, confirmLabel: submit }))) return;
    setBusy(true);
    setMessage(null);
    const value = String(new FormData(form).get(field) ?? "");
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: value }),
    }).catch(() => null);
    setBusy(false);
    if (response?.ok) {
      setMessage({ ok: true, text: "Salvo." });
      router.refresh();
    } else {
      const data = (await response?.json().catch(() => null)) as { error?: string } | null;
      setMessage({ ok: false, text: data?.error ?? "Não foi possível salvar." });
    }
  }
  return (
    <form className="cost-inline-form" onSubmit={onSubmit}>
      <label className="filter-field">
        {label}
        <input name={field} inputMode="decimal" defaultValue={initial} placeholder={placeholder} />
      </label>
      <button className="button secondary" disabled={busy}>
        {busy ? "Salvando…" : submit}
      </button>
      {message && (
        <span role={message.ok ? "status" : "alert"} className={message.ok ? "cost-ok" : "cost-bad"}>
          {message.text}
        </span>
      )}
    </form>
  );
}

export const BudgetForm = ({ initial }: { initial: string }) => (
  <ValueForm
    endpoint="/api/admin/ia/budget"
    field="limit"
    label="Limite do mês (R$)"
    placeholder="500,00"
    initial={initial}
    submit="Salvar limite"
    confirmTitle="Salvar o limite mensal?"
    confirmText="O novo limite vale para o mês atual e zera os alertas de 80% e 100% já enviados."
  />
);
export const FxForm = () => (
  <ValueForm
    endpoint="/api/admin/ia/fx"
    field="rate"
    label="Nova cotação (vazio remove a fixa)"
    placeholder="Usar a PTAX automática"
    initial=""
    submit="Salvar cotação"
    confirmTitle="Salvar a cotação do dólar?"
    confirmText="A cotação vale a partir de hoje para os próximos custos; o histórico já registrado não muda. Cotação vazia volta a usar a PTAX."
  />
);
