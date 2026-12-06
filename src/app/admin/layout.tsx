import { exigirAdministrador } from "@/lib/sesion";

export const dynamic = "force-dynamic";

export default async function LayoutAdmin({ children }: { children: React.ReactNode }) {
  const admin = await exigirAdministrador();
  return (
    <>
      <div className="sesion">
        <span>Sesión: {admin.nombre}</span>
        <form action="/salir" method="post">
          <button type="submit" className="secundario">Salir</button>
        </form>
      </div>
      {children}
    </>
  );
}
