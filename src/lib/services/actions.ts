/** Ações que uma solicitação pode pedir. Um só lugar: nomes, o que o Coral executa e quais pedem voucher. */
export const CARD_PROTECTION_ACTION = "DESCONSIDERAR_DMA_CARTAO";

export const ACTION_LABELS: Record<string, string> = {
  CONSIDERAR_DMA: "Considerar DMA",
  DESCONSIDERAR_DMA: "Desconsiderar DMA",
  [CARD_PROTECTION_ACTION]: "Desconsiderar (Proteção do cartão de crédito)",
};

/** Ações que o atendente pode escolher ao abrir uma solicitação. */
export const REQUEST_ACTIONS = ["CONSIDERAR_DMA", "DESCONSIDERAR_DMA", CARD_PROTECTION_ACTION] as const;
export type RequestAction = (typeof REQUEST_ACTIONS)[number];

export const isRequestAction = (value: unknown): value is RequestAction => REQUEST_ACTIONS.includes(value as RequestAction);
export const actionLabel = (actionType: string) => ACTION_LABELS[actionType] ?? actionType;
export const isCardProtection = (actionType: string) => actionType === CARD_PROTECTION_ACTION;

/** No Coral, a proteção do cartão é um "desconsiderar" como outro qualquer; a diferença está no contrato exigido. */
export const coralAction = (actionType: string): "CONSIDERAR_DMA" | "DESCONSIDERAR_DMA" =>
  actionType === "CONSIDERAR_DMA" ? "CONSIDERAR_DMA" : "DESCONSIDERAR_DMA";
