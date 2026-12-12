import { useEffect, useState } from "react";
import { api } from "../api";
import { usePermiso } from "../App";
import type { CuentaCobro, Glosa, CarteraResumen, Factura } from "../types";

const ESTADO_BADGE: Record<string, string> = {
  RADICADA: "badge-azul",
  EN_ESTUDIO: "badge-ambar",
  GLOSADA: "badge-rojo",
  PAGADA: "badge-verde",
  CERRADA: "badge-gris",
};

const GLOSA_BADGE: Record<string, string> = {
  RADICADA: "badge-rojo",
  RESPONDIDA: "badge-ambar",
  LEVANTADA: "badge-verde",
  PARCIAL: "badge-ambar",
  ACEPTADA: "badge-gris",
};

// Códigos de glosa más comunes en facturación de servicios de salud en Colombia
const CODIGOS_GLOSA = [
  { codigo: "FA", etiqueta: "FA — Factura no corresponde" },
  { codigo: "TA", etiqueta: "TA — Tarifa" },
  { codigo: "CO", etiqueta: "CO — Cobertura" },
  { codigo: "DG", etiqueta: "DG — Documentos soporte" },
  { codigo: "CG", etiqueta: "CG — Contrato" },
  { codigo: "SA", etiqueta: "SA — Servicio aplicado" },
  { codigo: "AA", etiqueta: "AA — Autorización de servicios" },
  { codigo: "CT", etiqueta: "CT — Cuentas médicas" },
  { codigo: "XX", etiqueta: "XX — Otra" },
];

const dinero = (n: number) => `$${Math.round(n).toLocaleString("es-CO")}`;

export default function Cartera() {
  const permitido = usePermiso("ADMIN", "FACTURADOR");
  const [cuentas, setCuentas] = useState<CuentaCobro[]>([]);
  const [resumen, setResumen] = useState<CarteraResumen[]>([]);
  const [facturasDisponibles, setFacturasDisponibles] = useState<Factura[]>([]);
  const [detalle, setDetalle] = useState<CuentaCobro | null>(null);

  // Formulario nueva cuenta
  const [entidad, setEntidad] = useState("");
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  const [observaciones, setObservaciones] = useState("");

  // Formulario glosa
  const [glosaCodigo, setGlosaCodigo] = useState("TA");
  const [glosaMotivo, setGlosaMotivo] = useState("");
  const [glosaValor, setGlosaValor] = useState(0);

  const [error, setError] = useState("");
  const [exito, setExito] = useState("");

  async function cargar() {
    try {
      const [c, r, f] = await Promise.all([
        api.get<CuentaCobro[]>("/api/cartera"),
        api.get<CarteraResumen[]>("/api/cartera/resumen/general"),
        api.get<Factura[]>("/api/facturacion"),
      ]);
      setCuentas(c);
      setResumen(r);
      setFacturasDisponibles(f.filter((x) => x.estado === "EMITIDA" && !(x as unknown as { cuentaId?: string }).cuentaId));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error cargando cartera");
    }
  }

  async function abrirDetalle(id: string) {
    setError("");
    try {
      setDetalle(await api.get<CuentaCobro>(`/api/cartera/${id}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error cargando la cuenta");
    }
  }

  useEffect(() => {
    if (permitido) cargar();
  }, [permitido]);

  async function radicar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setExito("");
    try {
      const r = await api.post<{ numero: string }>("/api/cartera", {
        entidad,
        facturaIds: Array.from(seleccion),
        observaciones: observaciones || undefined,
      });
      setExito(`Cuenta ${r.numero} radicada a ${entidad} por ${dinero(totalSeleccionado)}`);
      setEntidad("");
      setSeleccion(new Set());
      setObservaciones("");
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error radicando la cuenta");
    }
  }

  async function agregarGlosa() {
    if (!detalle) return;
    setError("");
    setExito("");
    try {
      await api.post(`/api/cartera/${detalle.id}/glosa`, {
        codigoMotivo: glosaCodigo,
        motivo: glosaMotivo,
        valorGlosado: glosaValor,
      });
      setExito("Glosa registrada");
      setGlosaMotivo("");
      setGlosaValor(0);
      await abrirDetalle(detalle.id);
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error registrando la glosa");
    }
  }

  async function responderGlosa(id: string, respuesta: string, valorAceptado: number, levantada: boolean) {
    setError("");
    try {
      await api.post(`/api/cartera/glosa/${id}/responder`, { respuesta, valorAceptado, levantada });
      setExito(levantada ? "Glosa respondida y levantada ✅" : "Glosa aceptada por la clínica");
      if (detalle) await abrirDetalle(detalle.id);
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error respondiendo la glosa");
    }
  }

  async function pagar(cuentaId: string) {
    const valor = prompt("Valor del pago recibido (COP):");
    if (!valor || isNaN(Number(valor))) return;
    try {
      await api.post(`/api/cartera/${cuentaId}/pagar`, { valorPagado: Number(valor) });
      setExito("Pago registrado");
      if (detalle && detalle.id === cuentaId) await abrirDetalle(cuentaId);
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error registrando el pago");
    }
  }

  if (!permitido) {
    return <div className="alerta alerta-error">⛔ Este módulo es para Facturación y Administradores.</div>;
  }

  const totalSeleccionado = facturasDisponibles
    .filter((f) => seleccion.has(f.id))
    .reduce((s, f) => s + f.total, 0);

  return (
    <div>
      <h1>Cartera — radicación y glosas</h1>
      <p className="descripcion">Radicación de cuentas a las EPS, gestión de glosas y control de pagos</p>

      {error && <div className="alerta alerta-error">{error}</div>}
      {exito && <div className="alerta alerta-exito">{exito}</div>}

      {/* Resumen de cartera por entidad */}
      <div className="tarjeta">
        <h2>📊 Cartera por EPS (envejecimiento)</h2>
        {resumen.length === 0 ? (
          <p className="vacio">Sin cartera pendiente</p>
        ) : (
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th>EPS / Entidad</th>
                  <th>Radicado</th>
                  <th>Glosado</th>
                  <th>Por cobrar</th>
                  <th>0-30 días</th>
                  <th>31-60</th>
                  <th>61-90</th>
                  <th>+90 días ⚠️</th>
                </tr>
              </thead>
              <tbody>
                {resumen.map((r) => (
                  <tr key={r.entidad}>
                    <td><strong>{r.entidad}</strong></td>
                    <td>{dinero(r.radicado)}</td>
                    <td>{r.glosado > 0 ? <span className="badge badge-rojo">{dinero(r.glosado)}</span> : "—"}</td>
                    <td><strong>{dinero(r.porCobrar)}</strong></td>
                    <td>{dinero(r.dias.d30)}</td>
                    <td>{dinero(r.dias.d60)}</td>
                    <td>{dinero(r.dias.d90)}</td>
                    <td>{r.dias.mas90 > 0 ? <span className="badge badge-rojo">{dinero(r.dias.mas90)}</span> : dinero(0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Nueva radicación */}
      <div className="tarjeta">
        <h2>📤 Nueva radicación de cuenta</h2>
        {facturasDisponibles.length === 0 ? (
          <p className="vacio">No hay facturas emitidas pendientes de radicar. Cree y emita facturas primero.</p>
        ) : (
          <form onSubmit={radicar}>
            <div className="form-grid" style={{ marginBottom: "1rem" }}>
              <div className="campo">
                <label>EPS / Entidad pagadora *</label>
                <input value={entidad} onChange={(e) => setEntidad(e.target.value)} required placeholder="Ej: EPS Sura" />
              </div>
              <div className="campo">
                <label>Observaciones</label>
                <input value={observaciones} onChange={(e) => setObservaciones(e.target.value)} placeholder="Opcional" />
              </div>
            </div>
            <div className="tabla-contenedor" style={{ maxHeight: "260px", overflowY: "auto" }}>
              <table className="tabla">
                <thead>
                  <tr><th></th><th>Factura</th><th>Fecha</th><th>Paciente</th><th>Total</th></tr>
                </thead>
                <tbody>
                  {facturasDisponibles.map((f) => (
                    <tr key={f.id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={seleccion.has(f.id)}
                          onChange={(e) => {
                            const n = new Set(seleccion);
                            if (e.target.checked) n.add(f.id);
                            else n.delete(f.id);
                            setSeleccion(n);
                          }}
                        />
                      </td>
                      <td><strong>{f.numero}</strong></td>
                      <td>{new Date(f.fecha).toLocaleDateString("es-CO")}</td>
                      <td>{nombreDeFactura(f)}</td>
                      <td>{dinero(f.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="btn-fila" style={{ alignItems: "center" }}>
              <button className="btn btn-primario" disabled={seleccion.size === 0 || !entidad.trim()}>
                📤 Radicar cuenta ({seleccion.size}) — {dinero(totalSeleccionado)}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Cuentas radicadas */}
      <div className="tarjeta">
        <h2>Cuentas radicadas ({cuentas.length})</h2>
        {cuentas.length === 0 ? (
          <p className="vacio">Aún no hay cuentas radicadas</p>
        ) : (
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Número</th><th>Fecha</th><th>Entidad</th><th>Radicado</th><th>Glosado</th><th>Estado</th><th></th>
                </tr>
              </thead>
              <tbody>
                {cuentas.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.numero}</strong></td>
                    <td>{new Date(c.fechaRadicacion).toLocaleDateString("es-CO")}</td>
                    <td>{c.entidad}</td>
                    <td>{dinero(c.valorRadicado)}</td>
                    <td>{c.valorGlosado > 0 ? <span className="badge badge-rojo">{dinero(c.valorGlosado)}</span> : "—"}</td>
                    <td><span className={`badge ${ESTADO_BADGE[c.estado]}`}>{c.estado}</span></td>
                    <td>
                      <button className="btn btn-secundario btn-pequeno" onClick={() => abrirDetalle(c.id)}>Ver detalle</button>{" "}
                      {c.estado !== "PAGADA" && c.estado !== "CERRADA" && (
                        <button className="btn btn-teal btn-pequeno" onClick={() => pagar(c.id)}>💵 Pago</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Detalle de cuenta */}
      {detalle && (
        <div className="tarjeta">
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
            <h2>📄 Cuenta {detalle.numero} — {detalle.entidad}</h2>
            <button className="btn btn-secundario btn-pequeno" onClick={() => setDetalle(null)}>✕ Cerrar</button>
          </div>
          <div className="stats">
            <div className="stat"><div className="valor">{dinero(detalle.valorRadicado)}</div><div className="etiqueta">Radicado</div></div>
            <div className="stat"><div className="valor">{dinero(detalle.valorGlosado)}</div><div className="etiqueta">Glosado</div></div>
            <div className="stat"><div className="valor">{dinero(detalle.valorAceptado)}</div><div className="etiqueta">Aceptado (recuperado)</div></div>
            <div className="stat"><div className="valor">{dinero(detalle.valorPagado)}</div><div className="etiqueta">Pagado</div></div>
          </div>

          <h3 style={{ fontSize: "0.95rem", margin: "1rem 0 0.5rem" }}>Facturas incluidas ({detalle.facturas?.length ?? 0})</h3>
          <table className="tabla">
            <thead><tr><th>Factura</th><th>Fecha</th><th>Paciente</th><th>Total</th></tr></thead>
            <tbody>
              {(detalle.facturas ?? []).map((f) => (
                <tr key={f.id}>
                  <td><strong>{f.numero}</strong></td>
                  <td>{new Date(f.fecha).toLocaleDateString("es-CO")}</td>
                  <td>{nombreDeFactura(f)}</td>
                  <td>{dinero(f.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h3 style={{ fontSize: "0.95rem", margin: "1.2rem 0 0.5rem" }}>Glosas ({detalle.glosas?.length ?? 0})</h3>
          {(detalle.glosas ?? []).length === 0 ? (
            <p className="vacio">Sin glosas — la cuenta está limpia</p>
          ) : (
            (detalle.glosas ?? []).map((g) => (
              <GlosaFila key={g.id} glosa={g} onResponder={responderGlosa} />
            ))
          )}

          {detalle.estado !== "PAGADA" && detalle.estado !== "CERRADA" && (
            <div className="tarjeta" style={{ background: "#f8fafc", marginTop: "1rem" }}>
              <h3 style={{ fontSize: "0.95rem", marginBottom: "0.7rem" }}>➕ Registrar glosa de la EPS</h3>
              <div className="form-grid">
                <div className="campo">
                  <label>Código de glosa</label>
                  <select value={glosaCodigo} onChange={(e) => setGlosaCodigo(e.target.value)}>
                    {CODIGOS_GLOSA.map((g) => <option key={g.codigo} value={g.codigo}>{g.etiqueta}</option>)}
                  </select>
                </div>
                <div className="campo">
                  <label>Valor glosado (COP) *</label>
                  <input type="number" min={1} value={glosaValor || ""} onChange={(e) => setGlosaValor(Number(e.target.value))} />
                </div>
                <div className="campo ancho-completo">
                  <label>Motivo detallado *</label>
                  <input value={glosaMotivo} onChange={(e) => setGlosaMotivo(e.target.value)} placeholder="Descripción de la observación de la EPS" />
                </div>
              </div>
              <div className="btn-fila">
                <button className="btn btn-peligro" onClick={agregarGlosa} disabled={glosaValor <= 0 || glosaMotivo.trim().length < 5}>
                  Registrar glosa
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Fila de glosa con respuesta inline
function GlosaFila({ glosa, onResponder }: { glosa: Glosa; onResponder: (id: string, respuesta: string, valor: number, levantada: boolean) => void }) {
  const [abierto, setAbierto] = useState(false);
  const [respuesta, setRespuesta] = useState("");
  const [valorAceptado, setValorAceptado] = useState(0);
  const [levantada, setLevantada] = useState(true);

  return (
    <div style={{ border: "1px solid var(--borde)", borderRadius: "8px", padding: "0.8rem", marginBottom: "0.6rem", background: "#fff" }}>
      <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.4rem" }}>
        <span>
          <span className={`badge ${GLOSA_BADGE[glosa.estado]}`}>{glosa.estado}</span>{" "}
          <strong>{glosa.codigoMotivo}</strong> — {glosa.motivo}
        </span>
        <span>
          <strong>{dinero(glosa.valorGlosado)}</strong>
          {glosa.valorAceptado != null && <> · aceptado: {dinero(glosa.valorAceptado)}</>}
        </span>
      </div>
      {glosa.respuesta && <p style={{ fontSize: "0.85rem", marginTop: "0.4rem", color: "var(--texto-suave)" }}>↩️ {glosa.respuesta}</p>}
      {glosa.estado === "RADICADA" && (
        <>
          <button className="btn btn-secundario btn-pequeno" style={{ marginTop: "0.4rem" }} onClick={() => setAbierto(!abierto)}>
            {abierto ? "✕ Cancelar respuesta" : "↩️ Responder glosa"}
          </button>
          {abierto && (
            <div className="form-grid" style={{ marginTop: "0.6rem" }}>
              <div className="campo ancho-completo">
                <label>Respuesta con soportes *</label>
                <textarea value={respuesta} onChange={(e) => setRespuesta(e.target.value)} rows={2} placeholder="Ej: Se adjunta historia clínica y autorización que soportan el servicio..." />
              </div>
              <div className="campo">
                <label>Valor que la EPS acepta (0 = levantada)</label>
                <input type="number" min={0} value={valorAceptado || ""} onChange={(e) => setValorAceptado(Number(e.target.value))} />
              </div>
              <div className="campo">
                <label>¿Se levantó la glosa?</label>
                <select value={levantada ? "si" : "no"} onChange={(e) => setLevantada(e.target.value === "si")}>
                  <option value="si">Sí — se recupera el valor</option>
                  <option value="no">No — se asume la glosa</option>
                </select>
              </div>
              <div className="campo ancho-completo">
                <button
                  className="btn btn-primario btn-pequeno"
                  disabled={respuesta.trim().length < 5}
                  onClick={() => onResponder(glosa.id, respuesta, valorAceptado, levantada)}
                >
                  Enviar respuesta
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function nombreDeFactura(f: Factura): string {
  const p = f.paciente;
  if (!p) return "—";
  return [p.primerNombre, p.primerApellido].filter(Boolean).join(" ") || "—";
}
