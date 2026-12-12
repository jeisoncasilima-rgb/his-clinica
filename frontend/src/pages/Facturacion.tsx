import { useEffect, useState } from "react";
import { api } from "../api";
import type { Factura, Paciente, Convenio, FacturaItem, Admision } from "../types";
import { nombrePaciente } from "../types";

const ESTADO_BADGE: Record<string, string> = {
  BORRADOR: "badge-gris",
  EMITIDA: "badge-verde",
  PAGADA: "badge-azul",
  ANULADA: "badge-rojo",
};

const ITEM_VACIO: FacturaItem = { tipo: "CONSULTA", codigo: "", descripcion: "", cantidad: 1, valorUnitario: 0 };

export default function Facturacion() {
  const [facturas, setFacturas] = useState<Factura[]>([]);
  const [pacientes, setPacientes] = useState<Paciente[]>([]);
  const [convenios, setConvenios] = useState<Convenio[]>([]);
  const [admisiones, setAdmisiones] = useState<Admision[]>([]);
  const [mostrarForm, setMostrarForm] = useState(false);
  const [pacienteId, setPacienteId] = useState("");
  const [convenioId, setConvenioId] = useState("");
  const [admisionId, setAdmisionId] = useState("");
  const [copago, setCopago] = useState(0);
  const [items, setItems] = useState<FacturaItem[]>([{ ...ITEM_VACIO }]);
  const [ripsJson, setRipsJson] = useState<Record<string, unknown> | null>(null);
  const [reglaCopago, setReglaCopago] = useState("");
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");

  async function cargar() {
    try {
      const [f, p, c, a] = await Promise.all([
        api.get<Factura[]>("/api/facturacion"),
        api.get<Paciente[]>("/api/pacientes"),
        api.get<Convenio[]>("/api/catalogos/convenios"),
        api.get<Admision[]>("/api/admisiones?estado=ACTIVA"),
      ]);
      setFacturas(f);
      setPacientes(p);
      setConvenios(c);
      setAdmisiones(a);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error cargando");
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  // Autocompletar valor desde la tarifa del convenio seleccionado
  function aplicarTarifa(index: number, cups: string) {
    const convenio = convenios.find((c) => c.id === convenioId);
    const tarifa = convenio?.tarifas?.find((t) => t.codigoCups === cups);
    const ni = [...items];
    ni[index].codigo = cups;
    if (tarifa) {
      ni[index].descripcion = tarifa.descripcion;
      ni[index].valorUnitario = tarifa.precioBase;
    }
    setItems(ni);
  }

  const total = items.reduce((s, i) => s + i.cantidad * i.valorUnitario, 0);

  // Copago automático: usa el régimen del paciente y el tipo del primer ítem
  async function calcularCopago() {
    setError("");
    setReglaCopago("");
    try {
      const paciente = pacientes.find((p) => p.id === pacienteId);
      if (!paciente) return;
      const res = await api.post<{ valor: number; regla: string }>("/api/copagos/calcular", {
        regimen: paciente.regimen,
        tipoServicio: items[0]?.tipo || "CONSULTA",
        valorServicio: items.reduce((s, i) => s + i.cantidad * i.valorUnitario, 0),
      });
      setCopago(res.valor);
      setReglaCopago(res.regla);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error calculando copago");
    }
  }

  async function crearFactura(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setExito("");
    try {
      await api.post("/api/facturacion", {
        pacienteId,
        admisionId: admisionId || undefined,
        convenioId: convenioId || undefined,
        copago,
        items: items.filter((i) => i.descripcion.trim() !== ""),
      });
      setExito("Factura creada en estado BORRADOR");
      setMostrarForm(false);
      setItems([{ ...ITEM_VACIO }]);
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error creando factura");
    }
  }

  async function emitir(id: string) {
    setError("");
    setRipsJson(null);
    try {
      const res = await api.post<{ factura: Factura; rips: Record<string, unknown> }>(`/api/facturacion/${id}/emitir`, {});
      setExito(`Factura ${res.factura.numero} emitida. RIPS JSON generado ✅`);
      setRipsJson(res.rips);
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error emitiendo");
    }
  }

  async function anular(id: string) {
    if (!confirm("¿Anular esta factura?")) return;
    try {
      await api.post(`/api/facturacion/${id}/anular`, {});
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error anulando");
    }
  }

  const admisionesPaciente = admisiones.filter((a) => a.pacienteId === pacienteId);

  return (
    <div>
      <h1>Facturación y RIPS</h1>
      <p className="descripcion">Facturación de servicios de salud y generación de RIPS (Res. 2275 de 2023)</p>

      {error && <div className="alerta alerta-error">{error}</div>}
      {exito && <div className="alerta alerta-exito">{exito}</div>}

      <div className="barra-acciones">
        <button className="btn btn-primario" onClick={() => setMostrarForm(!mostrarForm)}>
          {mostrarForm ? "✕ Cancelar" : "+ Nueva factura"}
        </button>
      </div>

      {mostrarForm && (
        <div className="tarjeta">
          <h2>Nueva factura</h2>
          <form onSubmit={crearFactura}>
            <div className="form-grid" style={{ marginBottom: "1rem" }}>
              <div className="campo">
                <label>Paciente *</label>
                <select value={pacienteId} onChange={(e) => { setPacienteId(e.target.value); setAdmisionId(""); }} required>
                  <option value="">Seleccione...</option>
                  {pacientes.map((p) => (
                    <option key={p.id} value={p.id}>{nombrePaciente(p)} — {p.numeroDocumento}</option>
                  ))}
                </select>
              </div>
              <div className="campo">
                <label>Admisión (opcional)</label>
                <select value={admisionId} onChange={(e) => setAdmisionId(e.target.value)} disabled={!pacienteId}>
                  <option value="">Sin admisión vinculada</option>
                  {admisionesPaciente.map((a) => (
                    <option key={a.id} value={a.id}>#{a.consecutivo} — {a.tipo.replace("_", " ")}</option>
                  ))}
                </select>
              </div>
              <div className="campo">
                <label>Convenio</label>
                <select value={convenioId} onChange={(e) => setConvenioId(e.target.value)}>
                  <option value="">Particular / Sin convenio</option>
                  {convenios.map((c) => (
                    <option key={c.id} value={c.id}>{c.nombre} ({c.manual})</option>
                  ))}
                </select>
              </div>
              <div className="campo">
                <label>Copago</label>
                <div style={{ display: "flex", gap: "0.4rem" }}>
                  <input type="number" min={0} value={copago} onChange={(e) => setCopago(Number(e.target.value))} />
                  <button
                    type="button"
                    className="btn btn-secundario btn-pequeno"
                    disabled={!pacienteId || items.length === 0}
                    title="Calcular copago según régimen y tipo de servicio"
                    onClick={calcularCopago}
                  >
                    🧮 Calcular
                  </button>
                </div>
                {reglaCopago && <small style={{ color: "var(--texto-suave)", marginTop: "0.2rem" }}>{reglaCopago}</small>}
              </div>
            </div>

            <h2>Ítems de la factura</h2>
            {items.map((item, i) => (
              <div key={i} className="form-grid" style={{ marginBottom: "0.7rem", paddingBottom: "0.7rem", borderBottom: "1px dashed var(--borde)" }}>
                <div className="campo">
                  <label>Tipo</label>
                  <select value={item.tipo} onChange={(e) => { const ni = [...items]; ni[i].tipo = e.target.value; setItems(ni); }}>
                    <option value="CONSULTA">Consulta</option>
                    <option value="PROCEDIMIENTO">Procedimiento</option>
                    <option value="MEDICAMENTO">Medicamento</option>
                    <option value="OTRO">Otro</option>
                  </select>
                </div>
                <div className="campo">
                  <label>Código CUPS</label>
                  {convenioId && (convenios.find((c) => c.id === convenioId)?.tarifas?.length ?? 0) > 0 ? (
                    <select value={item.codigo} onChange={(e) => aplicarTarifa(i, e.target.value)}>
                      <option value="">Seleccione tarifa...</option>
                      {convenios.find((c) => c.id === convenioId)?.tarifas?.map((t) => (
                        <option key={t.id} value={t.codigoCups}>{t.codigoCups} — {t.descripcion}</option>
                      ))}
                    </select>
                  ) : (
                    <input value={item.codigo} onChange={(e) => { const ni = [...items]; ni[i].codigo = e.target.value; setItems(ni); }} placeholder="Ej: 890201" />
                  )}
                </div>
                <div className="campo">
                  <label>Descripción *</label>
                  <input value={item.descripcion} onChange={(e) => { const ni = [...items]; ni[i].descripcion = e.target.value; setItems(ni); }} required />
                </div>
                <div className="campo">
                  <label>Cantidad</label>
                  <input type="number" min={1} value={item.cantidad} onChange={(e) => { const ni = [...items]; ni[i].cantidad = Number(e.target.value); setItems(ni); }} />
                </div>
                <div className="campo">
                  <label>Valor unitario</label>
                  <input type="number" min={0} value={item.valorUnitario} onChange={(e) => { const ni = [...items]; ni[i].valorUnitario = Number(e.target.value); setItems(ni); }} />
                </div>
                <div className="campo">
                  <label>Subtotal</label>
                  <input value={`$${(item.cantidad * item.valorUnitario).toLocaleString("es-CO")}`} disabled />
                </div>
              </div>
            ))}
            <div className="btn-fila">
              <button type="button" className="btn btn-secundario btn-pequeno" onClick={() => setItems([...items, { ...ITEM_VACIO }])}>
                + Agregar ítem
              </button>
            </div>
            <p style={{ marginTop: "0.75rem", fontSize: "1.1rem" }}>
              <strong>Total: ${total.toLocaleString("es-CO")}</strong>
            </p>
            <div className="btn-fila">
              <button type="submit" className="btn btn-primario">Guardar factura</button>
            </div>
          </form>
        </div>
      )}

      {ripsJson && (
        <div className="tarjeta">
          <h2>📄 RIPS JSON generado (estructura Res. 2275)</h2>
          <div className="json-viewer">{JSON.stringify(ripsJson, null, 2)}</div>
        </div>
      )}

      <div className="tarjeta">
        <h2>Facturas ({facturas.length})</h2>
        {facturas.length === 0 ? (
          <p className="vacio">No hay facturas registradas</p>
        ) : (
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Número</th>
                  <th>Fecha</th>
                  <th>Paciente</th>
                  <th>Convenio</th>
                  <th>Total</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {facturas.map((f) => (
                  <tr key={f.id}>
                    <td><strong>{f.numero}</strong></td>
                    <td>{new Date(f.fecha).toLocaleDateString("es-CO")}</td>
                    <td>{nombrePaciente(f.paciente)}</td>
                    <td>{f.convenio?.nombre || "Particular"}</td>
                    <td>${f.total.toLocaleString("es-CO")}</td>
                    <td><span className={`badge ${ESTADO_BADGE[f.estado]}`}>{f.estado}</span></td>
                    <td>
                      {f.estado === "BORRADOR" && (
                        <>
                          <button className="btn btn-teal btn-pequeno" onClick={() => emitir(f.id)}>Emitir + RIPS</button>{" "}
                          <button className="btn btn-peligro btn-pequeno" onClick={() => anular(f.id)}>Anular</button>
                        </>
                      )}
                      {f.estado === "EMITIDA" && (
                        <a href={`/api/facturacion/${f.id}/rips`} onClick={(e) => {
                          e.preventDefault();
                          api.get(`/api/facturacion/${f.id}/rips`).then((d) => {
                            const blob = new Blob([JSON.stringify(d, null, 2)], { type: "application/json" });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement("a");
                            a.href = url;
                            a.download = `rips_${f.numero}.json`;
                            a.click();
                          });
                        }}>
                          <button className="btn btn-secundario btn-pequeno">⬇ Descargar RIPS</button>
                        </a>
                      )}
                    </td>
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
