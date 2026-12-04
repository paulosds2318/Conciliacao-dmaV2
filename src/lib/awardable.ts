/**
 * Premiável do contrato, como o Coral informa no `awardable` do acordo comercial (`cdpData`): "yes", "no" ou "voucher-required"
 * (premiável, mas exige voucher para a exclusão; a tela do Coral mostra "Sim, necessário voucher para exclusão").
 * Conferido em produção (acordo BSPTWEB: "voucher-required") e na homologação (acordo 2DIRIGEM: "yes").
 */
export type AwardableStatus = "YES" | "NO" | "VOUCHER_REQUIRED" | "OTHER";
export type Awardable = { status: AwardableStatus; code: string };

export const VOUCHER_REQUIRED_NOTE = "necessário voucher para exclusão";

/** Interpreta o valor do `awardable`. Um código que o app não conhece vira OTHER, com o código como veio; nulo ou vazio vira null. */
export function parseAwardable(value: unknown): Awardable | null {
  if (typeof value === "boolean") return value ? { status: "YES", code: "yes" } : { status: "NO", code: "no" };
  if (typeof value !== "string") return null;
  const code = value.trim();
  if (!code) return null;
  const normalized = code.toLowerCase().replace(/[\s_]+/g, "-");
  if (["yes", "sim", "true", "1"].includes(normalized)) return { status: "YES", code };
  if (["no", "nao", "não", "false", "0"].includes(normalized)) return { status: "NO", code };
  if (normalized === "voucher-required") return { status: "VOUCHER_REQUIRED", code };
  return { status: "OTHER", code: code.slice(0, 40) };
}

/** Texto principal da coluna "Premiável". */
export function awardableHeadline(awardable: Awardable | null | undefined) {
  if (!awardable) return "—";
  if (awardable.status === "YES" || awardable.status === "VOUCHER_REQUIRED") return "Sim";
  return awardable.status === "NO" ? "Não" : awardable.code;
}

/** Observação em letra menor, só quando o premiável tem condição. */
export function awardableNote(awardable: Awardable | null | undefined) {
  return awardable?.status === "VOUCHER_REQUIRED" ? VOUCHER_REQUIRED_NOTE : null;
}

/** Texto numa linha só, para o CSV: "Sim, necessário voucher para exclusão". */
export function awardableText(awardable: Awardable | null | undefined) {
  const note = awardableNote(awardable);
  return note ? `${awardableHeadline(awardable)}, ${note}` : awardableHeadline(awardable);
}
