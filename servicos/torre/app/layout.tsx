import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ace Labs Torre",
  robots: { index: false, follow: false },
  // Instalada no iPhone abre sem a barra do Safari e com o nome "Torre".
  appleWebApp: { capable: true, title: "Torre", statusBarStyle: "default" },
  // Ícones explícitos: com "icons" definido, o Next deixa de usar app/icon.svg, por isso o do separador vai também aqui.
  icons: {
    icon: [
      { url: "/icones/torre.svg", type: "image/svg+xml" },
      { url: "/icones/192.png", type: "image/png", sizes: "192x192" },
    ],
    apple: "/icones/180.png",
  },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0d0f14" };

// Aspeto escuro por omissão; só fica claro se a pessoa o escolher. Aplica-se antes de a página aparecer, para não piscar.
const TEMA_INICIAL =
  '(function(){try{if(localStorage.getItem("torre-tema")!=="claro")document.documentElement.setAttribute("data-tema","escuro")}catch(e){document.documentElement.setAttribute("data-tema","escuro")}})();';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-PT" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: TEMA_INICIAL }} />
      </head>
      <body className="font-sans">{children}</body>
    </html>
  );
}
