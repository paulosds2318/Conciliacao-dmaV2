import type { DocumentComparison, DocumentIdentity } from "@/lib/integrations/openrouter";
import { detectDocumentType } from "@/lib/document-types";
import { parseUsage } from "@/lib/ai-cost";
import { getModelConfig } from "@/lib/server/ai-models";
import { aiSuspendedByBudget, recordAiCall } from "@/lib/server/ai-usage";

type JsonObject = Record<string, unknown>;
function asObject(value: unknown): JsonObject {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as JsonObject) : {};
}
function readText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  const normalized = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (!text || ["nao informado", "nao identificado", "nao localizado", "ilegivel", "indisponivel", "null", "n/a"].includes(normalized))
    return null;
  return text;
}
function normalizeName(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}
const nameParticles = new Set(["da", "das", "de", "do", "dos", "e"]);
function nameTokens(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token && !nameParticles.has(token));
}
export function namesIdentifySamePerson(first: string, second: string) {
  const normalizedFirst = normalizeName(first);
  const normalizedSecond = normalizeName(second);
  if (normalizedFirst === normalizedSecond) return true;
  const [shorter, longer] =
    normalizedFirst.length <= normalizedSecond.length ? [normalizedFirst, normalizedSecond] : [normalizedSecond, normalizedFirst];
  // OCR often joins words; accept a substantial name when it appears intact in the longer form.
  if (shorter.length >= 8 && longer.includes(shorter)) return true;
  const firstTokens = nameTokens(first);
  const secondTokens = nameTokens(second);
  const [shortTokens, longTokens] = firstTokens.length <= secondTokens.length ? [firstTokens, secondTokens] : [secondTokens, firstTokens];
  return shortTokens.length >= 2 && shortTokens.every((token) => longTokens.includes(token));
}
export function correctStoredNameComparison(raw: unknown): unknown {
  const comparison = asObject(raw);
  const identity = asObject(comparison.identity);
  const voucher = asObject(identity.voucher);
  const contract = asObject(identity.contract);
  const voucherName = readText(voucher.name);
  const contractName = readText(contract.name);
  if (!voucherName || !contractName || !Array.isArray(comparison.fields)) return raw;
  const nameMatch = namesIdentifySamePerson(voucherName, contractName);
  return {
    ...comparison,
    fields: comparison.fields.map((rawField) => {
      const field = asObject(rawField);
      const fieldName = typeof field.name === "string" ? normalizeName(field.name) : "";
      return fieldName.includes("nomecompletodocliente") ? { ...field, match: nameMatch } : rawField;
    }),
  };
}
function normalizeCpf(value: string) {
  return value.replace(/\D/g, "");
}
/** Ignora pontuação, espaços, caixa e zeros à esquerda ao comparar números de contrato. */
export function normalizeContractNumber(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .replace(/^0+(?=\d)/, "");
}
/** Normaliza o código de reserva Foco (R + 7 dígitos + "-" + ano); devolve null se não houver um. */
export function normalizeReservationCode(value: string | null) {
  const match = value
    ?.toUpperCase()
    .replace(/\s/g, "")
    .match(/R(\d{7})-?(\d{2})/);
  return match ? `R${match[1]}-${match[2]}` : null;
}
export function contractNumbersMatch(expected: string, found: string) {
  const normalizedExpected = normalizeContractNumber(expected);
  if (!normalizedExpected) return false;
  if (normalizedExpected === normalizeContractNumber(found)) return true;
  // Aceita prefixos como "RA" no documento quando os dígitos do contrato são idênticos.
  const digits = (value: string) => value.replace(/\D/g, "").replace(/^0+/, "");
  return digits(expected).length >= 4 && digits(expected) === digits(found);
}
function makeIdentity(raw: unknown): DocumentIdentity {
  const root = asObject(raw);
  const voucher = asObject(root.voucher);
  const contract = asObject(root.contract);
  const voucherName = readText(voucher.name);
  const voucherCpf = readText(voucher.cpf);
  const contractName = readText(contract.name);
  const contractCpf = readText(contract.cpf);
  const voucherCpfDigits = voucherCpf ? normalizeCpf(voucherCpf) : "";
  const contractCpfDigits = contractCpf ? normalizeCpf(contractCpf) : "";
  return {
    voucher: { name: voucherName, cpf: voucherCpf },
    contract: { name: contractName, cpf: contractCpf },
    cpfMatch: voucherCpfDigits.length === 11 && contractCpfDigits.length === 11 ? voucherCpfDigits === contractCpfDigits : null,
    nameMatch: voucherName && contractName ? namesIdentifySamePerson(voucherName, contractName) : null,
  };
}

export async function comparePdfs(
  voucher: Uint8Array | null,
  contract: Uint8Array,
  expectedContractNumber: string,
  context: { requestId?: string } = {},
): Promise<DocumentComparison> {
  // Valores colados com aspas ou espaços no painel da AWS fazem o OpenRouter recusar a chamada.
  const cleanEnv = (value: string | undefined) =>
    value
      ?.trim()
      .replace(/^["']|["']$/g, "")
      .trim();
  const key = cleanEnv(process.env.OPENROUTER_API_KEY);
  if (!key) throw new Error("Configure OPENROUTER_API_KEY para a análise documental.");
  const { primary, fallback } = await getModelConfig();
  // O modelo reserva só entra se o principal falhar nas duas tentativas.
  const candidates = [primary, ...(fallback && fallback !== primary ? [fallback] : [])];
  if (await aiSuspendedByBudget())
    throw new Error("IA_SUSPENSA_LIMITE: o limite mensal de custo da IA foi atingido. Um administrador pode aumentá-lo em Custos de IA.");
  const toPart = (bytes: Uint8Array, filename: string) => {
    const mimeType = detectDocumentType(bytes);
    if (!mimeType) throw new Error(`Formato de arquivo não suportado em ${filename}.`);
    const data = `data:${mimeType};base64,${Buffer.from(bytes).toString("base64")}`;
    return mimeType === "application/pdf"
      ? { type: "file", file: { filename: `${filename}.pdf`, file_data: data } }
      : { type: "image_url", image_url: { url: data } };
  };
  const systemPrompt = [
    voucher
      ? "Analise os documentos anexados (PDF ou imagem): primeiro o voucher, depois o contrato de locacao."
      : "Analise o documento anexado (PDF ou imagem): somente o contrato de locacao foi enviado, nao ha voucher. Retorne identity.voucher com name e cpf null.",
    "No contrato de locacao, localize tambem o numero do contrato (numero do contrato, RA, rent agreement ou equivalente) e copie exatamente como aparece em contractNumber; se nao encontrar, retorne null.",
    "Localize especificamente o nome completo do cliente/locatario principal e o CPF dessa mesma pessoa em cada documento.",
    "Vouchers podem estar em outros idiomas (ingles, espanhol, holandes, alemao, portugues de Portugal) e vir de parceiros como Discover Cars, Rentalcars, Booking.com, Decolar, Rentcars, Auto Europe ou EconomyBookings. Nesses casos o titular aparece como Main driver, Driver name, Conductor principal, Hoofdbestuurder, Hauptfahrer ou similar, e o documento costuma ser passaporte em vez de CPF: use esse nome e, se nao houver CPF, retorne cpf null (nunca coloque numero de passaporte no campo cpf).",
    "Localize tambem o codigo da reserva Foco no formato R seguido de 7 digitos, hifen e 2 digitos (ex.: R1531330-25). No voucher ele aparece como Voucher, Confirmation number, Supplier reference, res. nr. ou similar; no contrato aparece como Reserva. Copie em reservation.voucher e reservation.contract, ou null se nao houver.",
    "Em voucherBrands, liste todos os nomes de empresas, marcas ou sites que aparecem no voucher (cabecalho, logotipo, canto superior, rotulos como 'Codigo da Solicitacao X' ou 'Origem: X', dominios .com e rodape), exceto a locadora Foco (Foco, Foco Rent a Car, Foco Aluguel de Carros). Em voucherOrigin, informe qual delas e o parceiro/agencia que vendeu a reserva; retorne null somente se nenhum parceiro aparecer. O parceiro e a marca devem vir SOMENTE do voucher (primeiro arquivo). Ignore o campo 'Origem' e qualquer marca do contrato de locacao da Foco (segundo arquivo): eles nao identificam o parceiro do voucher. Sem voucher, retorne voucherOrigin null e voucherBrands vazio.",
    "No contrato, nao confunda o cliente/locatario principal com condutor adicional, fiador, atendente ou empresa. No voucher, identifique o titular/cliente associado a reserva.",
    "Copie o CPF exatamente como aparece, mantendo pontuacao quando houver. Nao invente, complete nem deduza nomes ou CPFs. Se estiver ausente, cortado ou ilegivel, retorne null.",
    "Em voucherIsContract, retorne true se o PRIMEIRO arquivo (o voucher) for na verdade um contrato de locacao da Foco (modelo com logotipo Foco, linha 'Contrato: AAA000000-00' com Status, Reserva, Confirmacao, Tarifa e Origem, secoes 'Dados da retirada', 'Dados do veiculo' e 'Precos de locacao' e os termos do contrato) e nao um voucher de parceiro ou agencia; retorne false se for um voucher; retorne null se nao der para avaliar ou se nao houver voucher.",
    "Em depositAmount, informe o valor em reais da caucao (garantia, deposito caucao ou pre-autorizacao no cartao de credito) que consta no contrato de locacao, como numero (ex.: 15000); retorne null se o contrato nao trouxer caucao.",
    "Compare os CPFs e os nomes, sem ignorar divergencias. Retorne somente JSON valido neste formato: {matches:boolean|null,confidence:number|null,contractNumber:string|null,voucherOrigin:string|null,voucherBrands:string[],reservation:{voucher:string|null,contract:string|null},identity:{voucher:{name:string|null,cpf:string|null},contract:{name:string|null,cpf:string|null}},fields:[{name:string,voucherValue:string|null,contractValue:string|null,match:boolean|null,evidence:string}],summary:string,voucherIsContract:boolean|null,depositAmount:number|null}.",
    "Inclua em fields as linhas CPF do cliente e Nome completo do cliente. Mantenha cada evidence com no maximo 150 caracteres e summary com no maximo 400 caracteres; nao transcreva trechos longos dos documentos. matches deve ser null se os documentos nao permitirem conclusao. A IA nao aprova a acao; a decisao final continua sendo do administrador.",
  ].join(" ");
  const request = (model: string) =>
    fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "HTTP-Referer": process.env.BETTER_AUTH_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:3000",
        "X-Title": "Conciliacao DMA",
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 16000,
        // O raciocínio consome o limite de tokens e a resposta chegava vazia ou cortada; a extração não precisa dele.
        reasoning: { enabled: false },
        // Pede o custo exato de cada chamada, que alimenta a tela de Custos de IA.
        usage: { include: true },
        messages: [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: voucher
                  ? "Leia os dados de identidade do cliente nos dois arquivos e cruze voucher com contrato."
                  : "Leia o numero do contrato e os dados de identidade do cliente no contrato anexado.",
              },
              ...(voucher ? [toPart(voucher, "voucher")] : []),
              toPart(contract, "contrato"),
            ],
          },
        ],
      }),
      signal: AbortSignal.timeout(120000),
      cache: "no-store",
    });
  type Completion = {
    id?: string;
    provider?: string;
    usage?: unknown;
    choices?: Array<{ finish_reason?: string; message?: { content?: string | Array<{ text?: string }> } }>;
  };
  const attemptsWith = async (model: string) => {
    let parsed: unknown;
    // Resposta vazia ou cortada costuma ser instabilidade do provedor da vez; uma nova tentativa normalmente resolve.
    for (let attempt = 1; ; attempt++) {
      const started = Date.now();
      const log = (extra: Omit<Parameters<typeof recordAiCall>[0], "model" | "requestId">) =>
        recordAiCall({ model, requestId: context.requestId, ...extra });
      let response: Response;
      try {
        response = await request(model);
      } catch (error) {
        await log({ latencyMs: Date.now() - started, status: "error", error: error instanceof Error ? error.message : "Falha de rede" });
        throw error;
      }
      if (!response.ok) {
        await log({ latencyMs: Date.now() - started, status: "error", error: `HTTP ${response.status}` });
        throw new Error(`OpenRouter respondeu com HTTP ${response.status}.`);
      }
      const body = (await response.json()) as Completion;
      const choice = body.choices?.[0];
      const content = choice?.message?.content;
      const text = typeof content === "string" ? content : content?.map((part) => part.text || "").join("") || "";
      const where = `modelo ${model}, provedor ${body.provider || "?"}, término ${choice?.finish_reason || "?"}`;
      const call = { provider: body.provider, generationId: body.id, usage: parseUsage(body.usage), latencyMs: Date.now() - started };
      try {
        if (!text.trim()) throw new Error(`IA_RESPOSTA_VAZIA: o OpenRouter não retornou conteúdo na análise (${where}).`);
        try {
          parsed = JSON.parse(text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
        } catch (error) {
          const detail = error instanceof Error ? error.message : "JSON inválido";
          if (choice?.finish_reason === "length")
            throw new Error(
              `IA_RESPOSTA_CORTADA: a resposta da IA ultrapassou o limite de tamanho e veio incompleta (${detail}; ${where}).`,
            );
          throw new Error(`IA_RESPOSTA_INVALIDA: a resposta da IA não estava em JSON válido (${detail}; ${where}).`);
        }
        await log({ ...call, status: "ok" });
        break;
      } catch (error) {
        // A tentativa que falhou também custou: fica registrada com o motivo.
        await log({ ...call, status: "error", error: error instanceof Error ? error.message : "Resposta inválida" });
        if (attempt >= 2) throw error;
      }
    }
    return parsed;
  };
  let parsed: unknown;
  for (const [index, model] of candidates.entries()) {
    try {
      parsed = await attemptsWith(model);
      break;
    } catch (error) {
      if (index === candidates.length - 1) throw error;
    }
  }
  const json = asObject(parsed);
  if (typeof json.summary !== "string") throw new Error("IA_RESPOSTA_INVALIDA: OpenRouter retornou uma análise em formato inválido.");

  const identity = makeIdentity(json.identity);
  const suppliedFields = Array.isArray(json.fields) ? json.fields.map(asObject) : [];
  const otherFields = suppliedFields.flatMap((field) => {
    if (typeof field.name !== "string" || /cpf|nome.*cliente|numero.*contrato|número.*contrato|reserva/i.test(field.name)) return [];
    return [
      {
        name: field.name,
        voucherValue: readText(field.voucherValue) || undefined,
        contractValue: readText(field.contractValue) || undefined,
        match: typeof field.match === "boolean" ? field.match : null,
        evidence: readText(field.evidence) || undefined,
      },
    ];
  });
  const foundContractNumber = readText(json.contractNumber);
  const contractNumber = {
    expected: expectedContractNumber,
    found: foundContractNumber,
    match: foundContractNumber ? contractNumbersMatch(expectedContractNumber, foundContractNumber) : null,
  };
  const rawReservation = asObject(json.reservation);
  const voucherReservation = voucher ? normalizeReservationCode(readText(rawReservation.voucher)) : null;
  const contractReservation = normalizeReservationCode(readText(rawReservation.contract));
  const reservation = {
    voucher: voucherReservation,
    contract: contractReservation,
    match: voucherReservation && contractReservation ? voucherReservation === contractReservation : null,
  };
  const fields: DocumentComparison["fields"] = [
    {
      name: `Número do contrato (Coral: ${expectedContractNumber})`,
      contractValue: foundContractNumber || undefined,
      match: contractNumber.match,
    },
    ...(voucher
      ? [
          {
            name: "Código da reserva",
            voucherValue: voucherReservation || undefined,
            contractValue: contractReservation || undefined,
            match: reservation.match,
          },
        ]
      : []),
    {
      name: "CPF do cliente",
      voucherValue: identity.voucher.cpf || undefined,
      contractValue: identity.contract.cpf || undefined,
      match: identity.cpfMatch,
    },
    {
      name: "Nome completo do cliente",
      voucherValue: identity.voucher.name || undefined,
      contractValue: identity.contract.name || undefined,
      match: identity.nameMatch,
    },
    ...otherFields,
  ];
  return {
    matches: contractNumber.match === false ? false : typeof json.matches === "boolean" ? json.matches : null,
    contractNumber,
    reservation,
    voucherOrigin: voucher ? readText(json.voucherOrigin) : null,
    voucherBrands:
      voucher && Array.isArray(json.voucherBrands) ? json.voucherBrands.flatMap((brand) => readText(brand) ?? []).slice(0, 20) : [],
    confidence: typeof json.confidence === "number" ? Math.max(0, Math.min(1, json.confidence)) : null,
    identity,
    voucherIsContract: voucher && typeof json.voucherIsContract === "boolean" ? json.voucherIsContract : null,
    depositAmount: typeof json.depositAmount === "number" && Number.isFinite(json.depositAmount) ? json.depositAmount : null,
    fields,
    summary: json.summary,
  };
}
