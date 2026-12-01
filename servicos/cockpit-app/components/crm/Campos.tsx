"use client";

// Campos de formulário partilhados no CRM (compradores e proprietários).
const BASE = "w-full rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-sm";
const BASE_ESCOLHA = "w-full rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-sm";

export function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-secundario">{label}</span>
      {children}
    </label>
  );
}

// Euros: só algarismos (pontos, vírgulas e espaços escritos são ignorados, para "595.000" não gravar 595).
// À vista, os milhares separam-se com um espaço e o € fica dentro do campo. O valor guardado é só algarismos.
export const soDigitos = (s: string) => {
  const t = String(s ?? "").trim();
  return /^\d+\.\d+$/.test(t) ? String(Math.round(Number(t))) : t.replace(/\D/g, "");
};
export const comEspacos = (s: string) => soDigitos(s).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

export function InputEuros({
  value,
  onChange,
  onBlur,
  placeholder,
  className = BASE,
}: {
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className="relative">
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={comEspacos(value)}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
        onBlur={onBlur}
        className={`${className} pr-7`}
      />
      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-secundario">€</span>
    </div>
  );
}

export function Euros({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Campo label={label}>
      <InputEuros value={value} onChange={onChange} />
    </Campo>
  );
}

export function Texto({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <Campo label={label}>
      <input
        type={type}
        value={value}
        required={required}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={BASE}
        // o browser aceita "ana@exemplo" sem domínio; o importador não, por isso exigir o ponto aqui também
        {...(type === "email" ? { pattern: "[^\\s@]+@[^\\s@]+\\.[^\\s@]+", title: "Email completo, por exemplo ana@exemplo.pt", autoComplete: "email" } : {})}
      />
    </Campo>
  );
}

export function Escolha({
  label,
  value,
  onChange,
  opcoes,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  opcoes: string[];
}) {
  return (
    <Campo label={label}>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={BASE_ESCOLHA}>
        <option value="">-</option>
        {/* um valor antigo que já não está na lista (por exemplo "Meta") continua visível, para não se perder ao guardar */}
        {value && !opcoes.includes(value) && <option value={value}>{value}</option>}
        {opcoes.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </Campo>
  );
}

const PREFIXOS_TEL = ["+351", "+34", "+33", "+44", "+49", "+41", "+55", "+1"];

// Telemóvel com prefixo separado do número (como no desenho: "campo prefixo + nr telefone").
export function CampoTelemovel({
  prefixo,
  numero,
  onPrefixo,
  onNumero,
}: {
  prefixo: string;
  numero: string;
  onPrefixo: (v: string) => void;
  onNumero: (v: string) => void;
}) {
  return (
    <Campo label="Telemóvel">
      <div className="flex gap-2">
        <select
          value={prefixo}
          onChange={(e) => onPrefixo(e.target.value)}
          className="rounded-lg border border-black/10 bg-white px-2 py-1.5 text-sm"
        >
          {PREFIXOS_TEL.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <input
          type="tel"
          inputMode="tel"
          value={numero}
          onChange={(e) => onNumero(e.target.value)}
          className="min-w-0 flex-1 rounded-lg border border-black/10 px-2.5 py-1.5 text-sm"
        />
      </div>
    </Campo>
  );
}
