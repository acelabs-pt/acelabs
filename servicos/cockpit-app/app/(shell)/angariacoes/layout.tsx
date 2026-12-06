import FundoAngariacoes from "@/components/angariacoes/FundoAngariacoes";

export default function AngariacoesLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <FundoAngariacoes />
      {children}
    </>
  );
}
