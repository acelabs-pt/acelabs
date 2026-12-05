"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { sbBrowser } from "@/lib/supabase-browser";
import { useToast } from "@/components/Toast";
import AtivarNotificacoes from "@/components/AtivarNotificacoes";
import OpcaoFaceId from "@/components/OpcaoFaceId";
import NomeDoAgente from "@/components/NomeDoAgente";
import AspetoDaApp from "@/components/AspetoDaApp";
import { esquecerAparelhoNativo } from "@/lib/nativo";
import { apagarDia } from "@/lib/semRede";
import { exportarCopiaCompleta, exportarLista } from "@/lib/exportarTudo";
import type { Entidade } from "@/lib/importar/esquemas";
import CampoPassword from "@/components/CampoPassword";
import ApagarConta from "@/components/ApagarConta";
import GoogleCalendar from "@/components/GoogleCalendar";

const cartao = "space-y-3 rounded-3xl border border-linha bg-white p-5";

export default function Conta() {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [repetir, setRepetir] = useState("");
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [aGuardar, setAGuardar] = useState(false);
  const [aExportar, setAExportar] = useState<string | null>(null);
  const { avisar } = useToast();

  useEffect(() => {
    sbBrowser()
      .auth.getUser()
      .then(({ data }) => setEmail(data.user?.email ?? null));
  }, []);

  async function mudar(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (password.length < 8) return setMsg({ tipo: "erro", texto: "A password precisa de pelo menos 8 caracteres." });
    if (password !== repetir) return setMsg({ tipo: "erro", texto: "As duas passwords não são iguais." });
    setAGuardar(true);
    const { error } = await sbBrowser().auth.updateUser({ password });
    setAGuardar(false);
    if (error) return setMsg({ tipo: "erro", texto: "Não foi possível mudar a password. Sai, volta a entrar e tenta outra vez." });
    setPassword("");
    setRepetir("");
    setMsg({ tipo: "ok", texto: "Password mudada." });
  }

  async function exportar(qual: Entidade | "tudo") {
    if (aExportar) return;
    setAExportar(qual);
    try {
      if (qual === "tudo") {
        const n = await exportarCopiaCompleta();
        const total = Object.values(n).reduce((a, b) => a + b, 0);
        avisar(`Cópia descarregada (${total.toLocaleString("pt-PT")} registos)`);
      } else {
        const n = await exportarLista(qual);
        avisar(`${n.toLocaleString("pt-PT")} ${n === 1 ? "linha descarregada" : "linhas descarregadas"}`);
      }
    } catch {
      avisar("Não foi possível descarregar. Verifica a rede e tenta outra vez.");
    } finally {
      setAExportar(null);
    }
  }

  async function sair() {
    apagarDia();
    await esquecerAparelhoNativo(); // antes do signOut: precisa da sessão para apagar a linha
    await sbBrowser().auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="cabecalho-fixo">
        <h1 className="text-4xl font-bold tracking-tight text-tinta md:text-5xl">Conta</h1>
        <p className="text-sm text-secundario">{email ?? "A carregar..."}</p>
      </div>

      <NomeDoAgente />
      <AspetoDaApp />

      <section className={cartao} data-so-web>
        <h2 className="text-sm font-semibold text-tinta">Instalar no telemóvel</h2>
        <p className="text-sm text-secundario">Fica no ecrã inicial como uma app, sem passar pelas lojas.</p>
        <Link href="/instalar" className="block rounded-full bg-black/5 py-3 text-center text-base font-medium text-tinta">
          Ver como
        </Link>
      </section>

      <AtivarNotificacoes />

      <GoogleCalendar />

      <OpcaoFaceId />

      <section className={cartao}>
        <h2 className="text-sm font-semibold text-tinta">Ajuda</h2>
        <p className="text-sm text-secundario">Guia rápido: importar, criar um comprador, uma angariação e usar o calendário.</p>
        <Link href="/ajuda" className="block rounded-full bg-black/5 py-3 text-center text-base font-medium text-tinta">
          Abrir a ajuda
        </Link>
      </section>

      <section className={cartao}>
        <h2 className="text-sm font-semibold text-tinta">Importar contactos</h2>
        <p className="text-sm text-secundario">Traz as tuas listas do Excel ou do Google Sheets.</p>
        <Link href="/importar" className="block rounded-full bg-black/5 py-3 text-center text-base font-medium text-tinta">
          Importar lista
        </Link>
      </section>

      <section className={cartao} aria-busy={!!aExportar}>
        <h2 className="text-sm font-semibold text-tinta">Descarregar os teus dados</h2>
        <p className="text-sm text-secundario">
          Em Excel (CSV), com as mesmas colunas dos modelos de importação. Serve de cópia e pode voltar a ser importado.
        </p>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ["compradores", "Compradores"],
              ["proprietarios", "Proprietários"],
              ["angariacoes", "Angariações"],
            ] as [Entidade, string][]
          ).map(([e, rotulo]) => (
            <button
              key={e}
              onClick={() => exportar(e)}
              disabled={!!aExportar}
              className="rounded-full bg-black/5 px-2 py-3 text-sm font-medium text-tinta disabled:opacity-60"
            >
              {aExportar === e ? "A preparar..." : rotulo}
            </button>
          ))}
        </div>
        <button
          onClick={() => exportar("tudo")}
          disabled={!!aExportar}
          className="w-full rounded-full border border-linha bg-white py-3 text-sm font-medium text-tinta disabled:opacity-60"
        >
          {aExportar === "tudo" ? "A preparar a cópia..." : "Cópia completa"}
        </button>
        <p className="text-xs text-secundario">A cópia completa junta tudo, incluindo tarefas, chamadas, planos e metas, num só ficheiro.</p>
      </section>

      <form onSubmit={mudar} className={cartao}>
        <h2 className="text-sm font-semibold text-tinta">Mudar a password</h2>
        <CampoPassword
          
          required
          autoComplete="new-password"
          placeholder="Nova password (mín. 8)"
          aria-label="Nova password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded-2xl border border-linha bg-white px-4 py-3.5 text-base"
        />
        <CampoPassword
          
          required
          autoComplete="new-password"
          placeholder="Repete a password"
          aria-label="Repete a password"
          value={repetir}
          onChange={(e) => setRepetir(e.target.value)}
          className="w-full rounded-2xl border border-linha bg-white px-4 py-3.5 text-base"
        />
        {msg && (
          <p role={msg.tipo === "erro" ? "alert" : "status"} className={`text-sm ${msg.tipo === "erro" ? "text-red-600" : "text-tinta"}`}>
            {msg.texto}
          </p>
        )}
        <button
          type="submit"
          disabled={aGuardar}
          className="w-full rounded-full bg-tinta py-3.5 text-base font-semibold text-white hover:bg-black disabled:opacity-60"
        >
          {aGuardar ? "A guardar..." : "Mudar password"}
        </button>
      </form>

      <button onClick={sair} className="w-full rounded-full border border-linha bg-white py-3.5 text-base font-semibold text-red-600">
        Sair
      </button>

      <ApagarConta />
    </div>
  );
}
