// Ecrã de abertura: o ícone do Cockpit aparece ao centro e o ponteiro acelera como um carro, a encher de azul o arco que forma
// o "C"; pára na ponta do C com um pequeno "boom" do ícone e a app abre logo a seguir, com o ícone a fazer zoom para dentro
// enquanto o fundo desaparece. Fica até a página estar pronta (mínimo 0,85 s, o tempo do ponteiro; máximo 1,8 s).
// Vem no HTML do servidor e anima só com CSS, por isso aparece no primeiro instante, antes de o React arrancar, tanto na app
// nativa do iPhone como na PWA. Só uma vez por sessão: navegar dentro da app ou recarregar não o repete.
// O passo a passo fica num atributo do <html> (data-abertura), que o React não toca: "sair" corre a saída, "fim"/"nao" esconde.
// As cores seguem o aspeto da app (claro: public/icons/cockpit-claro.svg; escuro: public/icons/cockpit.svg), ver globals.css.

// Corre no <head>, antes de o ecrã aparecer: decide se mostra e marca a saída quando a página acabar de carregar.
export const ABERTURA_INICIAL =
  '(function(){var h=document.documentElement;try{if(sessionStorage.getItem("cockpit-aberto")){h.setAttribute("data-abertura","nao");return}sessionStorage.setItem("cockpit-aberto","1")}catch(e){}' +
  'var t0=Date.now(),feito=0;function sair(){if(feito)return;feito=1;setTimeout(function(){h.setAttribute("data-abertura","sair");setTimeout(function(){h.setAttribute("data-abertura","fim")},340)},Math.max(0,850-(Date.now()-t0)))}' +
  'if(document.readyState==="complete")sair();else addEventListener("load",sair);setTimeout(sair,1800)})();';

// O desenho do logo: um "C" que é um mostrador (arco de 270 graus, raio 128, espessura 66, centro 268,256, aberto à direita)
// e o ponteiro com eixo apontado para a ponta de cima do C.
const ARCO = "M358.51 346.51A128 128 0 1 1 358.51 165.49";

// Rasto do ponteiro (tipo radar): um leque de 88 graus atrás dele, feito de fatias finas com opacidade a cair para trás, que
// roda preso ao ponteiro. Só aparece enquanto ele acelera (ver .ab-rasto em globals.css). Desenhado com o ponteiro a apontar
// para a direita (0 graus); o grupo de cima roda-o para a posição final.
const RASTO = Array.from({ length: 22 }, (_, i) => {
  const r = 96, cx = 268, cy = 256, p = (a: number) => `${(cx + r * Math.cos((a * Math.PI) / 180)).toFixed(2)} ${(cy + r * Math.sin((a * Math.PI) / 180)).toFixed(2)}`;
  const a2 = -4 * i + 0.6, a1 = -4 * (i + 1);
  return { d: `M${cx} ${cy}L${p(a1)}A${r} ${r} 0 0 1 ${p(a2)}Z`, o: (0.85 * (1 - i / 22) ** 1.6).toFixed(3) };
});

export default function Abertura() {
  return (
    <div id="abertura" aria-hidden="true">
      <div className="abertura-icone">
        <svg viewBox="0 0 512 512">
          <rect className="ab-fundo" width="512" height="512" rx="115" />
          <path className="ab-trilho" d={ARCO} fill="none" strokeWidth="66" />
          <path
            className="abertura-preenchido ab-c"
            d={ARCO}
            pathLength={100}
            strokeDasharray="100"
            fill="none"
            strokeWidth="66"
          />
          <g className="abertura-agulha">
            <g transform="rotate(315 268 256)">
              <g className="ab-rasto">
                {RASTO.map((f) => (
                  <path key={f.d} d={f.d} fillOpacity={f.o} />
                ))}
              </g>
              <g className="ab-ponteiro">
                <path d="M268 241L350 251A5 5 0 0 1 350 261L268 271Z" />
                <circle cx="268" cy="256" r="26" />
              </g>
            </g>
          </g>
          <circle className="ab-fundo" cx="268" cy="256" r="8" />
        </svg>
      </div>
    </div>
  );
}
