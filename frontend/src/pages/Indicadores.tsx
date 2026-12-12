import { useEffect, useState } from "react";
import { api } from "../api";
import { usePermiso } from "../App";
import type { Indicadores } from "../types";

const dinero = (n: number) => `$${Math.round(n).toLocaleString("es-CO")}`;

/** Gráfica de barras horizontal simple en SVG */
function Barras({ datos, formatear }: { datos: { etiqueta: string; valor: number }[]; formatear: (n: number) => string }) {
  if (datos.length === 0) return <p className="vacio">Sin datos todavía</p>;
  const max = Math.max(...datos.map((d) => d.valor), 1);
  const ancho = 640;
  const altoBarra = 30;
  const alto = datos.length * (altoBarra + 10) + 10;

  return (
    <svg viewBox={`0 0 ${ancho} ${alto}`} style={{ width: "100%" }}>
      {datos.map((d, i) => {
        const y = 10 + i * (altoBarra + 10);
        const w = (d.valor / max) * (ancho - 260);
        return (
          <g key={i}>
            <text x={0} y={y + 19} fontSize={12} fill="#1e293b">
              {d.etiqueta.length > 32 ? d.etiqueta.slice(0, 31) + "…" : d.etiqueta}
            </text>
            <rect x={200} y={y} width={Math.max(w, 2)} height={altoBarra} rx={5} fill="#1f8ac0" />
            <text x={200 + Math.max(w, 2) + 8} y={y + 19} fontSize={12} fill="#0b3b5e" fontWeight={600}>
              {formatear(d.valor)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default function Indicadores() {
  const permitido = usePermiso("ADMIN");
  const [ind, setInd] = useState<Indicadores | null>(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    if (!permitido) return;
    api.get<Indicadores>("/api/indicadores")
      .then(setInd)
      .catch((e) => setError(e instanceof Error ? e.message : "Error cargando indicadores"))
      .finally(() => setCargando(false));
  }, [permitido]);

  if (!permitido) {
    return <div className="alerta alerta-error">⛔ Este módulo es exclusivo del administrador.</div>;
  }
  if (cargando) return <p className="cargando">Cargando indicadores...</p>;
  if (error) return <div className="alerta alerta-error">{error}</div>;
  if (!ind) return null;

  return (
    <div>
      <h1>Indicadores gerenciales</h1>
      <p className="descripcion">Facturación, cartera, ocupación y productividad — datos de los últimos 30-90 días</p>

      <div className="stats">
        <div className="stat"><div className="valor">{ind.hoy.citas}</div><div className="etiqueta">Citas hoy</div></div>
        <div className="stat"><div className="valor">{ind.hoy.atenciones}</div><div className="etiqueta">Atenciones hoy</div></div>
        <div className="stat"><div className="valor">{ind.ocupacion.ocupadas}/{ind.ocupacion.total}</div><div className="etiqueta">Camas ocupadas ({ind.ocupacion.porcentaje}%)</div></div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.25rem" }}>
        <div className="tarjeta">
          <h2>💰 Facturación últimos 90 días por convenio</h2>
          <Barras datos={ind.facturacionPorConvenio.map((f) => ({ etiqueta: f.nombre, valor: f.total }))} formatear={dinero} />
        </div>

        <div className="tarjeta">
          <h2>👩‍⚕️ Productividad por médico (30 días)</h2>
          <Barras datos={ind.productividadPorMedico.map((m) => ({ etiqueta: m.medico, valor: m.atenciones }))} formatear={(n) => `${n} atenciones`} />
        </div>

        <div className="tarjeta" style={{ gridColumn: "1 / -1" }}>
          <h2>🏦 Cartera por EPS</h2>
          {ind.carteraPorEntidad.length === 0 ? (
            <p className="vacio">Sin cartera pendiente</p>
          ) : (
            <div className="tabla-contenedor">
              <table className="tabla">
                <thead>
                  <tr><th>EPS</th><th>Radicado</th><th>Glosado</th><th>Por cobrar</th></tr>
                </thead>
                <tbody>
                  {ind.carteraPorEntidad.map((c) => (
                    <tr key={c.entidad}>
                      <td><strong>{c.entidad}</strong></td>
                      <td>{dinero(c.radicado)}</td>
                      <td>{c.glosado > 0 ? <span className="badge badge-rojo">{dinero(c.glosado)}</span> : "—"}</td>
                      <td><strong>{dinero(c.porCobrar)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
