"use client";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

type Message = { ok: boolean; text: string } | null;

/** Troca do modelo principal e do reserva. Os campos sugerem os modelos da lista sincronizada. */
export function ModelsForm({
  primary,
  fallback,
  models,
}: {
  primary: string;
  fallback: string;
  models: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const data = new FormData(event.currentTarget);
    const response = await fetch("/api/admin/ia/models", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ primary: data.get("primary"), fallback: data.get("fallback") }),
    }).catch(() => null);
    setBusy(false);
    if (response?.ok) {
      setMessage({ ok: true, text: "Modelo salvo. Vale para as próximas análises." });
      router.refresh();
    } else {
      const body = (await response?.json().catch(() => null)) as { error?: string } | null;
      setMessage({ ok: false, text: body?.error ?? "Não foi possível salvar." });
    }
  }
  return (
    <form className="models-form" onSubmit={submit}>
      <datalist id="ai-models">
        {models.map((model) => (
          <option key={model.id} value={model.id}>
            {model.name}
          </option>
        ))}
      </datalist>
      <label className="filter-field">
        Modelo principal
        <input name="primary" list="ai-models" defaultValue={primary} placeholder="ex.: provedor/modelo" required />
      </label>
      <label className="filter-field">
        Modelo reserva (opcional)
        <input name="fallback" list="ai-models" defaultValue={fallback} placeholder="usado se o principal falhar" />
      </label>
      <button className="button primary" disabled={busy}>
        {busy ? "Salvando…" : "Salvar"}
      </button>
      {message && (
        <span role={message.ok ? "status" : "alert"} className={message.ok ? "cost-ok" : "cost-bad"}>
          {message.text}
        </span>
      )}
    </form>
  );
}

export function SyncModelsButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  async function sync() {
    setBusy(true);
    setMessage(null);
    const response = await fetch("/api/admin/ia/models/sync", { method: "POST" }).catch(() => null);
    setBusy(false);
    const body = (await response?.json().catch(() => null)) as { count?: number; error?: string } | null;
    if (response?.ok) {
      setMessage({ ok: true, text: `${body?.count ?? 0} modelos sincronizados.` });
      router.refresh();
    } else setMessage({ ok: false, text: body?.error ?? "Não foi possível sincronizar." });
  }
  return (
    <div className="cost-inline-form">
      <button type="button" className="button secondary" onClick={sync} disabled={busy}>
        {busy ? "Sincronizando…" : "Sincronizar modelos"}
      </button>
      {message && (
        <span role={message.ok ? "status" : "alert"} className={message.ok ? "cost-ok" : "cost-bad"}>
          {message.text}
        </span>
      )}
    </div>
  );
}
