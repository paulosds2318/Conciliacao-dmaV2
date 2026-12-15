import { redirect } from "next/navigation";
import { ModelsForm, SyncModelsButton } from "@/components/ai-models-form";
import { DEFAULT_AI_MODEL, perMillion } from "@/lib/ai-models";
import { modelsOverview } from "@/lib/server/ai-models";
import { getUser } from "@/lib/server/auth";

const stamp = (date: Date) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
const usd = (value: number | null) => (value === null ? "—" : value.toLocaleString("en-US", { maximumFractionDigits: 2 }));
const SOURCE = {
  admin: "escolhido por um administrador",
  env: "definido em OPENROUTER_MODEL no servidor",
  default: "padrão do sistema",
} as const;

export default async function AiModelsPage() {
  const user = await getUser();
  if (!user) redirect("/login?redirect=/modelos-ia");
  if (user.role !== "admin") redirect("/minhas-solicitacoes");
  const { config, catalog, history, stats } = await modelsOverview();
  const entry = (id: string | null) => (id ? catalog.find((model) => model.modelId === id) : undefined);
  const labels: Record<string, string> = { primary_model: "principal", fallback_model: "reserva" };
  const synced = catalog[0]?.syncedAt;

  const info = (id: string, title: string) => {
    const model = entry(id);
    const call = stats.find((row) => row.model === id);
    return (
      <article key={title}>
        <span>{title}</span>
        <strong className="model-id">{id}</strong>
        <small>
          {model
            ? `Entrada / saída: US$ ${usd(perMillion(model.promptPriceUsd?.toString()))} / ${usd(perMillion(model.completionPriceUsd?.toString()))} por 1 mi de tokens · ${model.acceptsFiles ? "lê PDF e imagem" : "não lê PDF nem imagem"}`
            : "Fora da lista sincronizada: preço desconhecido."}
          {call
            ? ` · 30 dias: ${call._count._all} chamadas, ${call._avg.latencyMs ? `${(call._avg.latencyMs / 1000).toFixed(1)} s` : "—"} em média`
            : ""}
        </small>
      </article>
    );
  };

  return (
    <main className="shell">
      <header className="page-heading">
        <div className="page-heading-left">
          <span className="eyebrow">Administração</span>
          <h1>Modelos de IA</h1>
          <p>
            Escolha o modelo que confere voucher e contrato, entre os disponíveis no OpenRouter.{" "}
            {synced ? `Lista sincronizada em ${stamp(synced)}.` : "A lista ainda não foi sincronizada."}
          </p>
        </div>
        <div className="page-heading-actions">
          <SyncModelsButton />
        </div>
      </header>

      {!process.env.OPENROUTER_API_KEY?.trim() && (
        <p role="alert" className="notice error-notice">
          OPENROUTER_API_KEY não está definida no servidor: a análise por IA fica desligada até configurar a chave.
        </p>
      )}

      <section className="summary" aria-label="Modelo em uso">
        {info(config.primary, "Modelo principal em uso")}
        {config.fallback ? (
          info(config.fallback, "Modelo reserva")
        ) : (
          <article>
            <span>Modelo reserva</span>
            <strong>Nenhum</strong>
            <small>Se o principal falhar nas duas tentativas, a análise é marcada como falha e o administrador pode reanalisar.</small>
          </article>
        )}
        <article>
          <span>Origem da escolha</span>
          <strong>{config.source === "default" ? "Padrão" : config.source === "env" ? "Servidor" : "Administrador"}</strong>
          <small>
            Principal {SOURCE[config.source]}.{config.updatedAt ? ` Atualizado em ${stamp(config.updatedAt)}.` : ""} Padrão do sistema:{" "}
            {DEFAULT_AI_MODEL}.
          </small>
        </article>
      </section>

      <section className="panel" aria-labelledby="h-trocar">
        <div className="panel-head">
          <div>
            <h2 id="h-trocar">Trocar modelo</h2>
            <p>
              Use um modelo que leia PDF e imagem: a análise envia os arquivos do voucher e do contrato. Vale a partir da próxima análise;
              as já feitas não mudam. O reserva só é usado se o principal falhar.
            </p>
          </div>
        </div>
        <ModelsForm
          primary={config.primary}
          fallback={config.fallback ?? ""}
          models={catalog.filter((m) => m.acceptsFiles).map((m) => ({ id: m.modelId, name: m.name }))}
        />
      </section>

      <section className="panel" aria-labelledby="h-hist">
        <div className="panel-head">
          <h2 id="h-hist">Histórico de trocas</h2>
        </div>
        {history.length === 0 ? (
          <p className="empty-text">Nenhuma troca registrada.</p>
        ) : (
          <ul className="models-history">
            {history.map((item) => (
              <li key={item.id}>
                <strong>
                  {stamp(item.changedAt)} · {item.changedByName ?? "—"}
                </strong>{" "}
                Modelo {labels[item.field] ?? item.field}: {item.oldValue ?? "(nenhum)"} para {item.newValue ?? "(nenhum)"}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
