import { exigirAdministrador } from "@/lib/sesion";
import { BarraSesion } from "../barra-sesion";
import { AvisoCambioHorario } from "./cambio-horario/aviso";
import { AvisoMisal } from "./lecturas/aviso-misal";

export const dynamic = "force-dynamic";

export default async function LayoutAdmin({ children }: { children: React.ReactNode }) {
  const admin = await exigirAdministrador();
  return (
    <>
      <BarraSesion admin={admin} />
      <AvisoCambioHorario />
      <AvisoMisal />
      {children}
    </>
  );
}
