import { redirect } from "next/navigation";
import { TourButton } from "./tour-button";
import { HELP_AREAS, HELP_FAQ, canSee } from "@/lib/help-content";
import { getUser } from "@/lib/server/auth";
import { roleOf } from "@/lib/menu";
import Link from "next/link";

export default async function HelpPage() {
  const user = await getUser();
  if (!user) redirect("/login?redirect=/ajuda");
  const role = roleOf(user.role);
  const areas = HELP_AREAS.filter((area) => canSee(role, area.audience));
  const faq = HELP_FAQ.filter((item) => canSee(role, item.audience));

  return (
    <main className="shell">
      <header className="page-heading">
        <div className="page-heading-left">
          <span className="eyebrow">Ajuda</span>
          <h1>Central de ajuda</h1>
          <p>
            O que cada tela faz, o que ela não faz e respostas rápidas. O conteúdo mostra o que vale para o seu perfil (
            {role === "admin" ? "administrador" : "atendente"}).
          </p>
        </div>
        <div className="page-heading-actions">
          <TourButton />
        </div>
      </header>
      <nav className="help-pills" aria-label="Assuntos da ajuda">
        {areas.map((area) => (
          <a key={area.id} href={`#${area.id}`}>
            {area.title}
          </a>
        ))}
        <a href="#perguntas">Perguntas frequentes</a>
      </nav>
      {areas.map((area) => (
        <section key={area.id} id={area.id} className="panel help-area" aria-labelledby={`${area.id}-t`}>
          <h2 id={`${area.id}-t`}>{area.title}</h2>
          {area.href && (
            <Link className="help-area-link" href={area.href}>
              Abrir a tela →
            </Link>
          )}
          <div className="help-cols">
            <div>
              <h3>O que faz</h3>
              <ul>
                {area.does.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
            </div>
            {area.doesNot && area.doesNot.length > 0 && (
              <div>
                <h3>O que não faz</h3>
                <ul>
                  {area.doesNot.map((text) => (
                    <li key={text}>{text}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      ))}
      <section id="perguntas" className="panel help-area help-faq" aria-labelledby="perguntas-t">
        <h2 id="perguntas-t">Perguntas frequentes</h2>
        {faq.map((item) => (
          <details key={item.q}>
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </section>
    </main>
  );
}
