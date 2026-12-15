import { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { parsePeriod } from "@/lib/ai-cost";
import { todayInSaoPaulo } from "@/lib/server/ai-usage";
import { isAllowed } from "@/lib/server/auth";

const cell = (value: unknown) => {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",;\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** Uma linha por chamada à IA no período mostrado na tela, em CSV (separador ponto e vírgula, abre direto no Excel). */
export async function GET(request: NextRequest) {
  const admin = await isAllowed(["admin"]);
  if (!admin) return new Response("Não autorizado", { status: 403 });
  const q = request.nextUrl.searchParams;
  const period = parsePeriod(
    { periodo: q.get("periodo") ?? undefined, de: q.get("de") ?? undefined, ate: q.get("ate") ?? undefined },
    todayInSaoPaulo(),
  );
  const rows = await db.$queryRaw<Array<Record<string, unknown>>>(Prisma.sql`
    SELECT to_char(c."at" AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI') AS quando, c.model AS modelo, c.status,
      r."contractName" AS contrato, c."promptTokens" AS tokens_entrada, c."completionTokens" AS tokens_saida,
      c."costUsd"::float8 AS custo_usd, c."fxRate"::float8 AS cotacao, c."costBrl"::float8 AS custo_brl, c."latencyMs" AS tempo_ms, c.error AS erro
    FROM ai_calls c LEFT JOIN dma_requests r ON r.id = c."requestId"
    WHERE (c."at" AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN ${period.from}::date AND ${period.to}::date
    ORDER BY c."at" DESC`);
  const columns = [
    "quando",
    "modelo",
    "status",
    "contrato",
    "tokens_entrada",
    "tokens_saida",
    "custo_usd",
    "cotacao",
    "custo_brl",
    "tempo_ms",
    "erro",
  ];
  const csv = "\uFEFF" + [columns.join(";"), ...rows.map((row) => columns.map((column) => cell(row[column])).join(";"))].join("\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="custos-ia-${period.from}_${period.to}.csv"`,
    },
  });
}
