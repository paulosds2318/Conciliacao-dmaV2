import Link from "next/link";
import { redirect } from "next/navigation";
import { BudgetForm, FxForm } from "@/components/ai-cost-forms";
import { br, parsePeriod } from "@/lib/ai-cost";
import { costOverview, fetchCredits, todayInSaoPaulo } from "@/lib/server/ai-usage";
import { getUser } from "@/lib/server/auth";

type Search = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
const PERIODS = [
  ["hoje", "Hoje"],
  ["7d", "7 dias"],
  ["mes", "Mês atual"],
  ["mesant", "Mês anterior"],
] as const;

const stamp = (date: Date) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);

export default async function AiCostsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await getUser();
  if (!user) redirect("/login?redirect=/custos-ia");
  if (user.role !== "admin") redirect("/minhas-solicitacoes");
  const sp = await searchParams;
  const today = todayInSaoPaulo();
  const period = parsePeriod({ periodo: one(sp.periodo), de: one(sp.de), ate: one(sp.ate) }, today);
  const currency = one(sp.moeda) === "USD" ? "USD" : "BRL";
  const [data, credits] = await Promise.all([costOverview(period), fetchCredits()]);

  const money = (brl: number, usd: number) =>
    currency === "BRL"
      ? `R$ ${brl.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : `US$ ${usd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
  const fxRate = data.fx.rate;
  const usdOfBrl = (brl: number) => (fxRate ? brl / fxRate : 0);
  const query = (extra: Record<string, string>) =>
    `/custos-ia?${new URLSearchParams({ periodo: period.mode, ...(period.mode === "custom" ? { de: period.from, ate: period.to } : {}), moeda: currency, ...extra })}`;
  const t = data.totals;
  const b = data.budget;
  const maxDay = Math.max(0.0001, ...data.perDay.map((x) => x.brl));
  const errorRate = t.period_n ? Math.round((t.period_errors / t.period_n) * 100) : 0;
  const withoutCost = data.recent.filter((call) => call.status === "ok" && call.costUsd === null).length;

  const kpis = [
    { label: "Custo no período", value: money(t.period_brl, t.period_usd), hint: period.label },
    { label: "Chamadas no período", value: String(t.period_n), hint: `${errorRate}% com erro` },
    { label: "Tokens no período", value: `${(t.period_tokens / 1_000_000).toFixed(2)} mi`, hint: "Entrada + saída" },
    { label: "Custo hoje", value: money(t.today_brl, usdOfBrl(t.today_brl)), hint: `${t.today_n} chamadas` },
    { label: "Projeção do mês atual", value: money(data.projectionBrl, usdOfBrl(data.projectionBrl)), hint: "No ritmo atual" },
    {
      label: "Saldo no OpenRouter",
      value: credits ? `US$ ${(credits.total - credits.usage).toFixed(2)}` : "—",
      hint: credits ? "Créditos disponíveis" : "Exige chave de gerenciamento",
    },
  ];

  return (
    <main className="shell">
      <header className="page-heading">
        <div className="page-heading-left">
          <span className="eyebrow">Administração</span>
          <h1>Custos de IA</h1>
          <p>Custo, tokens, tempo e erros de cada chamada à IA que confere voucher e contrato, em reais e dólares.</p>
        </div>
        <div className="page-heading-actions" role="group" aria-label="Moeda">
          {(
            [
              ["BRL", "R$"],
              ["USD", "US$"],
            ] as const
          ).map(([key, label]) => (
            <Link
              key={key}
              className={`button ${currency === key ? "primary" : "secondary"}`}
              href={query({ moeda: key })}
              aria-current={currency === key ? "true" : undefined}
            >
              {label}
            </Link>
          ))}
        </div>
      </header>

      <section className="panel" aria-label="Filtro de período">
        <div className="cost-periods" role="group" aria-label="Período">
          {PERIODS.map(([key, label]) => (
            <Link
              key={key}
              className={`button ${period.mode === key ? "primary" : "secondary"}`}
              href={`/custos-ia?periodo=${key}&moeda=${currency}`}
              aria-current={period.mode === key ? "true" : undefined}
            >
              {label}
            </Link>
          ))}
          <form className="cost-custom" action="/custos-ia">
            <input type="hidden" name="periodo" value="custom" />
            <input type="hidden" name="moeda" value={currency} />
            <label className="filter-field">
              De
              <input type="date" name="de" defaultValue={period.from} max={today} required />
            </label>
            <label className="filter-field">
              Até
              <input type="date" name="ate" defaultValue={period.to} max={today} required />
            </label>
            <button className="button secondary">Aplicar</button>
          </form>
        </div>
        <p className="cost-note">
          Período mostrado: <strong>{period.label}</strong>. O resumo, o custo por dia e a tabela seguem este período; “Custo hoje”, a
          projeção e o limite são sempre do mês atual.
        </p>
      </section>

      <section className="summary" aria-label="Resumo de custos">
        {kpis.map((kpi) => (
          <article key={kpi.label}>
            <span>{kpi.label}</span>
            <strong>{kpi.value}</strong>
            <small>{kpi.hint}</small>
          </article>
        ))}
      </section>

      <section className="panel" aria-labelledby="h-limite">
        <div className="panel-head">
          <div>
            <h2 id="h-limite">Limite mensal: {b.pct === null ? "não definido" : `${Math.round(b.pct)}% usado`}</h2>
            <p>
              R$ {b.spent.toFixed(2)} de {b.limit === null ? "—" : `R$ ${b.limit.toFixed(2)}`} no mês. Os administradores são avisados no
              sininho em 80% e 100%.{" "}
              {process.env.AI_SUSPEND_AT_LIMIT === "true"
                ? "Ao atingir 100%, a análise por IA é suspensa até o limite ser aumentado."
                : "Ao atingir 100%, a análise continua funcionando e só avisa."}
            </p>
          </div>
        </div>
        <div
          className="cost-meter"
          role="img"
          aria-label={b.pct === null ? "Limite não definido" : `${Math.round(b.pct)}% do limite usado`}
        >
          <div style={{ width: `${Math.min(100, b.pct ?? 0)}%` }} className={b.pct !== null && b.pct >= 80 ? "warn" : undefined} />
        </div>
        <BudgetForm initial={b.limit === null ? "" : String(b.limit)} />
      </section>

      <div className="cost-grid">
        <section className="panel" aria-labelledby="h-dia">
          <div className="panel-head">
            <div>
              <h2 id="h-dia">{data.monthly ? "Custo por mês" : "Custo por dia"}</h2>
              <p>{period.label}, em R$</p>
            </div>
          </div>
          {data.perDay.length === 0 ? (
            <p className="empty-text">Nenhuma chamada neste período.</p>
          ) : (
            <>
              <div className="cost-bars" role="list" aria-label="Custo por período">
                {data.perDay.map((x) => (
                  <div
                    key={x.k}
                    role="listitem"
                    title={`${x.k}: R$ ${x.brl.toFixed(4)}`}
                    aria-label={`${x.label}: R$ ${x.brl.toFixed(4)}`}
                    style={{ height: `${Math.max(2, (x.brl / maxDay) * 170)}px` }}
                  />
                ))}
              </div>
              <div className="cost-bars-labels" aria-hidden="true">
                {data.perDay.map((x) => (
                  <span key={x.k}>{x.label}</span>
                ))}
              </div>
            </>
          )}
        </section>

        <section className="panel" aria-labelledby="h-cambio">
          <div className="panel-head">
            <h2 id="h-cambio">Câmbio usado na conversão</h2>
          </div>
          <div className="cost-fx">
            <div>
              <span className="cost-fx-label">PTAX mais recente (Banco Central)</span>
              <strong>{data.fx.ptax ? `R$ ${Number(data.fx.ptax.rate).toFixed(4)}` : "—"}</strong>
              <small>{data.fx.ptax ? `buscada em ${br(data.fx.ptax.date)}` : "Ainda não buscada"}</small>
            </div>
            <div>
              <span className="cost-fx-label">Cotação fixada por administrador</span>
              <strong>{data.fx.manual ? `R$ ${Number(data.fx.manual.rate).toFixed(4)}` : "Usando a PTAX"}</strong>
            </div>
          </div>
          <FxForm />
          <p className="cost-note">Cada chamada guarda a cotação do dia em que aconteceu. Mudar a cotação não altera o histórico.</p>
        </section>
      </div>

      <section className="panel" aria-labelledby="h-modelo">
        <div className="panel-head">
          <div>
            <h2 id="h-modelo">Por modelo</h2>
            <p>Chamadas, tokens, custo, tempo médio de resposta e taxa de erro no período.</p>
          </div>
          <a
            className="button secondary"
            href={`/api/admin/ia/export?${new URLSearchParams({ periodo: period.mode, de: period.from, ate: period.to })}`}
          >
            Exportar CSV
          </a>
        </div>
        <div className="table-wrap" tabIndex={0}>
          <table className="dashboard-table dashboard-numbers">
            <thead>
              <tr>
                <th>Modelo</th>
                <th>Chamadas</th>
                <th>Tokens entrada</th>
                <th>Tokens saída</th>
                <th>Custo</th>
                <th>Tempo médio</th>
                <th>Erros</th>
              </tr>
            </thead>
            <tbody>
              {data.byModel.length === 0 && (
                <tr>
                  <td className="empty" colSpan={7}>
                    Sem chamadas no período.
                  </td>
                </tr>
              )}
              {data.byModel.map((row) => (
                <tr key={String(row.model)}>
                  <td className="strong">{String(row.model)}</td>
                  <td>{row.calls}</td>
                  <td>{Number(row.tin).toLocaleString("pt-BR")}</td>
                  <td>{Number(row.tout).toLocaleString("pt-BR")}</td>
                  <td>{money(Number(row.brl), Number(row.usd))}</td>
                  <td>{row.latency ? `${(Number(row.latency) / 1000).toFixed(1)} s` : "—"}</td>
                  <td>{Math.round(Number(row.err) * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel" aria-labelledby="h-recentes">
        <div className="panel-head">
          <div>
            <h2 id="h-recentes">Monitoramento: últimas chamadas</h2>
            <p>
              As 15 mais recentes, com o resultado de cada uma. Erros mostram o motivo.
              {withoutCost > 0 ? ` ${withoutCost} chamada(s) bem-sucedida(s) vieram sem custo do OpenRouter e não entram nos totais.` : ""}
            </p>
          </div>
        </div>
        <div className="table-wrap" tabIndex={0}>
          <table className="dashboard-table dashboard-numbers">
            <thead>
              <tr>
                <th>Quando</th>
                <th>Contrato</th>
                <th>Modelo</th>
                <th>Resultado</th>
                <th>Tempo</th>
                <th>Tokens</th>
                <th>Custo</th>
              </tr>
            </thead>
            <tbody>
              {data.recent.length === 0 && (
                <tr>
                  <td className="empty" colSpan={7}>
                    Nenhuma chamada nos últimos 31 dias.
                  </td>
                </tr>
              )}
              {data.recent.map((call) => (
                <tr key={call.id}>
                  <td>{stamp(call.at)}</td>
                  <td className="strong">
                    {call.requestId && call.contractName ? <Link href={`/solicitacoes/${call.requestId}`}>{call.contractName}</Link> : "—"}
                  </td>
                  <td>{call.model}</td>
                  <td>
                    <span className={`status ${call.status === "ok" ? "status-pago" : "status-inadimplente"}`}>
                      {call.status === "ok" ? "Sucesso" : "Erro"}
                    </span>
                    {call.error && <small className="cost-error">{call.error.slice(0, 90)}</small>}
                  </td>
                  <td>{call.latencyMs ? `${(call.latencyMs / 1000).toFixed(1)} s` : "—"}</td>
                  <td>{((call.promptTokens ?? 0) + (call.completionTokens ?? 0)).toLocaleString("pt-BR")}</td>
                  <td>{call.costBrl !== null ? money(Number(call.costBrl), Number(call.costUsd ?? 0)) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
