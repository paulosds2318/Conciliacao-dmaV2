/**
 * Proteção do cartão de crédito: o cliente abre mão da proteção da Foco e deixa uma caução maior. O contrato anexado precisa
 * trazer essa caução. A conferência só alerta o administrador (que decide); este módulo lê o valor no texto do contrato.
 */
export const MIN_CARD_DEPOSIT_BRL = 15000;

export type DepositCheck = { found: number | null; ok: boolean };

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Valores em reais escritos como R$ 15.000,00, 15.000,00 ou R$ 15000 (inteiro puro só vale com R$ na frente). */
function moneyValues(text: string) {
  const values: number[] = [];
  for (const match of text.matchAll(/(r\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{2}))?/g)) {
    const [, symbol, whole, cents] = match;
    if (!symbol && !cents && !whole.includes(".")) continue;
    values.push(Number(whole.replace(/\./g, "")) + (cents ? Number(cents) / 100 : 0));
  }
  return values;
}

/** Maior valor escrito logo depois da palavra "caução" (as 160 letras seguintes de cada ocorrência). */
export function depositInText(text: string | null): number | null {
  if (!text) return null;
  const body = plain(text);
  let best: number | null = null;
  for (const hit of body.matchAll(/cau[cç][aã]o/g)) {
    for (const value of moneyValues(body.slice(hit.index, hit.index + 160))) if (best === null || value > best) best = value;
  }
  return best;
}

/** Junta o que o texto do contrato mostra e o que a IA leu; vale o maior valor encontrado. */
export function checkCardDeposit(contractText: string | null, aiAmount: number | null | undefined): DepositCheck {
  const fromText = depositInText(contractText);
  const fromAi = typeof aiAmount === "number" && Number.isFinite(aiAmount) && aiAmount > 0 ? aiAmount : null;
  const found = fromText === null ? fromAi : fromAi === null ? fromText : Math.max(fromText, fromAi);
  return { found, ok: found !== null && found >= MIN_CARD_DEPOSIT_BRL };
}
