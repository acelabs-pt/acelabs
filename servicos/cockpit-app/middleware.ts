import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { COOKIE_CLIENTE, configSb, modoVariosClientes } from "@/lib/clientes";

// Sem sessão só se pode entrar, pedir um link de recuperação ou usar o link recebido por email (convite ou recuperação).
const ROTAS_PUBLICAS = ["/login", "/recuperar", "/nova-password"];
// Não precisam de cliente escolhido: é por aqui que se escolhe (ecrã do código, ou link de convite com o código no endereço).
const ROTAS_SEM_CLIENTE = ["/cliente", "/convite", "/google-ligado"];

export async function middleware(req: NextRequest) {
  const caminho = req.nextUrl.pathname;
  if (ROTAS_SEM_CLIENTE.some((p) => caminho.startsWith(p))) return NextResponse.next();

  const cfg = configSb(req.cookies.get(COOKIE_CLIENTE)?.value);
  if (!cfg) {
    // Vários clientes e nenhum escolhido (ou código que já não existe): pede o código.
    if (modoVariosClientes()) {
      const url = req.nextUrl.clone();
      url.pathname = "/cliente";
      url.search = "";
      return NextResponse.redirect(url);
    }
    return new NextResponse("Cockpit sem configuração: faltam NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY.", { status: 500 });
  }

  const isPublica = ROTAS_PUBLICAS.some((p) => caminho.startsWith(p));

  let response = NextResponse.next();

  const supabase = createServerClient(cfg.url, cfg.anon, {
    cookies: {
      getAll() {
        return req.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => req.cookies.set(name, value));
        response = NextResponse.next({ request: req });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // getClaims() verifica a assinatura e a validade do token localmente (chaves públicas do Supabase, em cache) e só
  // vai ao Supabase para renovar uma sessão expirada: poupa uma viagem de rede em cada navegação. Para o gate de acesso
  // chega; os dados continuam protegidos pelas regras da base de dados (RLS), que validam o token em cada pedido.
  const {
    data: claims,
  } = await supabase.auth.getClaims();
  const user = claims?.claims ?? null;

  if (!user && !isPublica) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  // Fora do login: assets estáticos e ficheiros da PWA (manifest, service worker, ícones,
  // ecrã offline) e o ficheiro dos links universais da Apple, que são pedidos sem sessão.
  // api/mercado/recolher: chamada pela rotina dos emails de alerta, protegida pelo próprio segredo (MERCADO_SEGREDO).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|offline.html|icons/|api/google/|api/mercado/recolher|api/mercado/zonas|\\.well-known/).*)"],
};
