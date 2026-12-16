/** Saudação da tela inicial, no horário de São Paulo: "Bom dia", "Boa tarde" ou "Boa noite". */
const TZ = "America/Sao_Paulo";

export function greetingForHour(hour: number) {
  if (hour >= 5 && hour < 12) return "Bom dia";
  if (hour >= 12 && hour < 18) return "Boa tarde";
  return "Boa noite";
}

/** Primeiro nome para a saudação ("Ana Souza" vira "Ana"). */
export const firstName = (fullName: string) => fullName.trim().split(/\s+/)[0] || fullName;

/** Saudação e data por extenso ("quarta-feira, 16 de dezembro de 2026") para o momento dado. */
export function greetingNow(now: Date = new Date()) {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }).format(now));
  const date = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(
    now,
  );
  return { greeting: greetingForHour(hour), date };
}
