import { useEffect, useState } from "react";
import { api } from "../api";
import { usePermiso } from "../App";
import type { AuditoriaLog } from "../types";

const ACCION_BADGE: Record<string, string> = {
  CREAR: "badge-verde",
  MODIFICAR: "badge-azul",
  ELIMINAR: "badge-rojo",
  DESACTIVAR: "badge-rojo",
  REACTIVAR: "badge-verde",
  EMITIR: "badge-azul",
  ANULAR: "badge-rojo",
  CERRAR_HC: "badge-gris",
  EGRESO: "badge-ambar",
  ACEPTAR: "badge-verde",
  RECHAZAR: "badge-rojo",
};

const ENTIDADES = ["", "PACIENTE", "ADMISION", "ATENCION", "FACTURA", "NOTA", "ESCALA_APLICADA", "CONSENTIMIENTO"];

export default function Auditoria() {
  const esAdmin = usePermiso("ADMIN");
  const [logs, setLogs] = useState<AuditoriaLog[]>([]);
  const [entidad, setEntidad] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);

  async function cargar(ent = entidad) {
    setCargando(true);
    try {
      setLogs(await api.get<AuditoriaLog[]>(`/api/auditoria?limite=150${ent ? `&entidad=${ent}` : ""}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error cargando auditoría");
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    if (esAdmin) cargar("");
  }, [esAdmin]);

  if (!esAdmin) {
    return <div className="alerta alerta-error">⛔ Este módulo es exclusivo del administrador.</div>;
  }

  return (
    <div>
      <h1>Auditoría del sistema</h1>
      <p className="descripcion">
        Trazabilidad completa: quién hizo qué y cuándo. Registro inmutable (requisito del estándar de habilitación del MinSalud).
      </p>

      {error && <div className="alerta alerta-error">{error}</div>}

      <div className="barra-acciones">
        <select value={entidad} onChange={(e) => { setEntidad(e.target.value); cargar(e.target.value); }}>
          {ENTIDADES.map((e) => (
            <option key={e} value={e}>{e === "" ? "Todas las entidades" : e}</option>
          ))}
        </select>
        <button className="btn btn-secundario" onClick={() => cargar()}>🔄 Actualizar</button>
      </div>

      <div className="tarjeta">
        {cargando ? (
          <p className="cargando">Cargando...</p>
        ) : logs.length === 0 ? (
          <p className="vacio">No hay registros de auditoría para este filtro</p>
        ) : (
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Fecha y hora</th>
                  <th>Usuario</th>
                  <th>Rol</th>
                  <th>Acción</th>
                  <th>Entidad</th>
                  <th>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td>{new Date(l.createdAt).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "medium" })}</td>
                    <td>
                      {l.usuarioNombre}
                      <br />
                      <small style={{ color: "var(--texto-suave)" }}>{l.usuarioEmail}</small>
                    </td>
                    <td>{l.rol}</td>
                    <td><span className={`badge ${ACCION_BADGE[l.accion] ?? "badge-gris"}`}>{l.accion}</span></td>
                    <td>{l.entidad}</td>
                    <td style={{ fontSize: "0.85rem" }}>{l.detalle || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
