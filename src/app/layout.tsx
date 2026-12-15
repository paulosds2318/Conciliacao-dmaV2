import type { Metadata, Viewport } from "next";
import { AppShell } from "@/components/app-shell";
import { ConfirmationProvider } from "@/components/confirmation-provider";
import { SessionTimeout } from "@/components/session-timeout";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import "./globals.css";

export const viewport: Viewport = { themeColor: "#F20000", width: "device-width", initialScale: 1 };
export const metadata: Metadata = {
  title: "Conciliação DMA | Foco Aluguel de Carros",
  description: "Solicitações e validação de ações de contratos",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" data-menu="open" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <ConfirmationProvider>
          <AppShell>{children}</AppShell>
          <SessionTimeout />
        </ConfirmationProvider>
      </body>
    </html>
  );
}
