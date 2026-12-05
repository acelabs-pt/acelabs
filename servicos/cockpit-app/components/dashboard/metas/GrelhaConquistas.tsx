// Grelha de conquistas (mais de 20 atividades): um quadrado por atividade, verdes os realizados,
// a encher da esquerda para a direita e de cima para baixo. As colunas ajustam-se à largura (auto-fill).
// Representa o progresso acumulado da meta, não os dias do calendário.
export default function GrelhaConquistas({ total, realizados, rotulo }: { total: number; realizados: number; rotulo: string }) {
  return (
    <div className="grid gap-[3px]" style={{ gridTemplateColumns: "repeat(auto-fill, 11px)" }} role="img" aria-label={rotulo}>
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className="metas-quadrado h-[11px] w-[11px] rounded-[3px]"
          data-realizado={i < realizados ? "1" : "0"}
          style={{ transitionDelay: `${Math.min(i * 6, 450)}ms` }}
        />
      ))}
    </div>
  );
}
