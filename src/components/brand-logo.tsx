/**
 * Marca do projeto: quadrado vermelho com duas setas em sentidos opostos (conciliação), no mesmo desenho do FocoJur
 * (quadrado arredondado + nome em duas cores). `inverse` troca as cores para usar sobre o painel vermelho do login.
 */
export function BrandSymbol({ inverse = false }: { inverse?: boolean }) {
  const background = inverse ? "#ffffff" : "#f20000";
  const stroke = inverse ? "#f20000" : "#ffffff";
  return (
    <svg className="brand-symbol" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <rect width="48" height="48" rx="11" fill={background} />
      <g fill="none" stroke={stroke} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 19h24M29 13l6 6-6 6" />
        <path d="M37 31H13M19 25l-6 6 6 6" />
      </g>
    </svg>
  );
}

/** Nome em duas linhas: "Conciliação" e, embaixo, "DMA" em vermelho. */
export function BrandWordmark() {
  return (
    <span className="menu-brand-text">
      <span className="brand-name">Conciliação</span>
      <span className="brand-sub">DMA</span>
    </span>
  );
}
