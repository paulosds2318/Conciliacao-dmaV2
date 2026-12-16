import { Suspense } from "react";
import { BrandSymbol } from "@/components/brand-logo";
import { LoginForm } from "@/components/login-form";

/** Login no mesmo padrão do FocoJur: painel de marca à esquerda e formulário à direita (no celular, o painel vira uma faixa no topo). */
export default function LoginPage() {
  return (
    <main className="login-split">
      <section className="login-panel" aria-label="Apresentação">
        <svg className="login-symbol" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
          <g fill="none" stroke="#ffffff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 19h24M29 13l6 6-6 6" />
            <path d="M37 31H13M19 25l-6 6 6 6" />
          </g>
        </svg>
        <div className="login-panel-brand">
          <BrandSymbol inverse />
          <span className="brand-name">Conciliação DMA</span>
        </div>
        <div className="login-panel-copy">
          <h1>
            Conciliação
            <br />
            DMA
          </h1>
          <p>Portal seguro de validação de solicitações</p>
        </div>
        <p className="login-panel-foot">DUO Technology · Grupo Foco</p>
      </section>
      <section className="login-side">
        <div className="login-card" role="group" aria-labelledby="login-title">
          <p className="login-eyebrow">Acesso restrito</p>
          <h2 id="login-title">Acessar sua conta</h2>
          <p className="login-lead">Insira suas credenciais corporativas</p>
          <Suspense fallback={<p>Carregando formulário…</p>}>
            <LoginForm />
          </Suspense>
          <p className="login-help">Gestão centralizada · Acessos criados por administradores Foco</p>
        </div>
      </section>
    </main>
  );
}
