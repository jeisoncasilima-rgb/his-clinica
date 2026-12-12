import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { usePermiso } from "../App";
import type { Cama, Cita, Factura, Admision } from "../types";
import { nombrePaciente } from "../types";

export default function Dashboard() {
  const puedeVerFacturacion = usePermiso("ADMIN", "FACTURADOR");
  const [camas, setCamas] = useState<Cama[]>([]);
  const [citasHoy, setCitasHoy] = useState<Cita[]>([]);
  const [admisionesActivas, setAdmisionesActivas] = useState<Admision[]>([]);
  const [facturas, setFacturas] = useState<Factura[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const hoy = new Date().toISOString().slice(0, 10);

    // Cada consulta por separado: si una falla, las demás siguen mostrando datos
    Promise.allSettled([
      api.get<Cama[]>("/api/admisiones/camas/censo"),
      api.get<Cita[]>(`/api/citas?fecha=${hoy}`),
      api.get<Admision[]>("/api/admisiones?estado=ACTIVA"),
      // Facturación solo se consulta si el rol tiene permiso (Admin/Facturación)
      puedeVerFacturacion
        ? api.get<Factura[]>("/api/facturacion")
        : Promise.resolve([] as Factura[]),
    ]).then((resultados) => {
      const [rCamas, rCitas, rAdm, rFac] = resultados;
      if (rCamas.status === "fulfilled") setCamas(rCamas.value);
      if (rCitas.status === "fulfilled") setCitasHoy(rCitas.value);
      if (rAdm.status === "fulfilled") setAdmisionesActivas(rAdm.value);
      if (rFac.status === "fulfilled") setFacturas(rFac.value);

      // Informar error solo si falló algo esencial (no el bloqueo de facturación)
      const fallos = [rCamas, rCitas, rAdm].filter((r) => r.status === "rejected");
      if (fallos.length > 0) {
        const motivo = (fallos[0] as PromiseRejectedResult).reason;
        setError(motivo instanceof Error ? motivo.message : "Error cargando el panel");
      }
    });
  }, [puedeVerFacturacion]);

  const ocupadas = camas.filter((c) => c.estado === "OCUPADA").length;
  const totalFacturado = facturas
    .filter((f) => f.estado === "EMITIDA" || f.estado === "PAGADA")
    .reduce((s, f) => s + f.total, 0);

  return (
    <div>
      <h1>Panel principal</h1>
      <p className="descripcion">Resumen de la operación del día — {new Date().toLocaleDateString("es-CO", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}</p>

      {error && <div className="alerta alerta-error">{error}</div>}

      <div className="stats">
        <div className="stat">
          <div className="valor">{citasHoy.length}</div>
          <div className="etiqueta">Citas programadas hoy</div>
        </div>
        <div className="stat">
          <div className="valor">{admisionesActivas.length}</div>
          <div className="etiqueta">Admisiones activas</div>
        </div>
        <div className="stat">
          <div className="valor">
            {ocupadas}/{camas.length}
          </div>
          <div className="etiqueta">Camas ocupadas</div>
        </div>
        {puedeVerFacturacion && (
          <div className="stat">
            <div className="valor">${totalFacturado.toLocaleString("es-CO")}</div>
            <div className="etiqueta">Facturado (emitidas)</div>
          </div>
        )}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.25rem" }}>
        <div className="tarjeta">
          <h2>📅 Citas de hoy</h2>
          {citasHoy.length === 0 ? (
            <p className="vacio">No hay citas programadas para hoy</p>
          ) : (
            <table className="tabla">
              <thead>
                <tr>
                  <th>Hora</th>
                  <th>Paciente</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {citasHoy.slice(0, 8).map((c) => (
                  <tr key={c.id}>
                    <td>{new Date(c.fechaHora).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" })}</td>
                    <td>{nombrePaciente(c.paciente)}</td>
                    <td><span className={`badge ${c.estado === "CONFIRMADA" ? "badge-verde" : c.estado === "CANCELADA" ? "badge-rojo" : "badge-azul"}`}>{c.estado}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="btn-fila">
            <Link to="/agenda"><button className="btn btn-secundario btn-pequeno">Ver agenda completa</button></Link>
          </div>
        </div>

        <div className="tarjeta">
          <h2>🛏️ Ocupación hospitalaria</h2>
          <div className="censo-grid">
            {camas.map((c) => (
              <div key={c.id} className={`cama-card ${c.estado.toLowerCase()}`}>
                <div className="numero">{c.numero}</div>
                <div className="info">
                  {c.estado === "OCUPADA" && c.admisionActual?.paciente
                    ? nombrePaciente(c.admisionActual.paciente)
                    : c.estado}
                </div>
              </div>
            ))}
          </div>
          <div className="btn-fila">
            <Link to="/admisiones"><button className="btn btn-secundario btn-pequeno">Gestionar admisiones</button></Link>
          </div>
        </div>
      </div>
    </div>
  );
}
