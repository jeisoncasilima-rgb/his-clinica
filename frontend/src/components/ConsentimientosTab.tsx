import { useEffect, useState } from "react";
import { api } from "../api";
import type { ConsentimientoPlantilla, ConsentimientoFirmado } from "../types";
import { nombrePaciente, type Paciente } from "../types";
import FirmaCanvas from "./FirmaCanvas";

interface Props {
  paciente: Paciente;
  admisionId?: string;
}

/** Pestaña de consentimientos informados: firma con testigo, acompañante y manuscrita */
export default function ConsentimientosTab({ paciente, admisionId }: Props) {
  const [plantillas, setPlantillas] = useState<ConsentimientoPlantilla[]>([]);
  const [seleccion, setSeleccion] = useState<ConsentimientoPlantilla | null>(null);
  const [acepta, setAcepta] = useState(true);
  const [acompananteNombre, setAcompananteNombre] = useState("");
  const [acompananteParentesco, setAcompananteParentesco] = useState("");
  const [testigoNombre, setTestigoNombre] = useState("");
  const [firma, setFirma] = useState<string | null>(null);
  const [firmados, setFirmados] = useState<ConsentimientoFirmado[]>([]);
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");

  useEffect(() => {
    api.get<ConsentimientoPlantilla[]>("/api/consentimientos/plantillas").then(setPlantillas).catch((e) => setError(e.message));
  }, []);

  async function cargarFirmados() {
    try {
      setFirmados(await api.get<ConsentimientoFirmado[]>(`/api/consentimientos/firmados?pacienteId=${paciente.id}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error cargando consentimientos");
    }
  }

  useEffect(() => {
    cargarFirmados();
  }, [paciente.id]);

  function textoPreview(): string {
    if (!seleccion) return "";
    return seleccion.texto
      .replace(/\[PACIENTE\]/g, nombrePaciente(paciente))
      .replace(/\[DOCUMENTO\]/g, `${paciente.tipoDocumento} ${paciente.numeroDocumento}`)
      .replace(/\[FECHA\]/g, new Date().toLocaleDateString("es-CO"))
      .replace(/\[INSTITUCION\]/g, "la institución");
  }

  async function firmar() {
    if (!seleccion) return;
    setError("");
    setExito("");
    try {
      await api.post("/api/consentimientos/firmar", {
        pacienteId: paciente.id,
        admisionId: admisionId || undefined,
        plantillaId: seleccion.id,
        acepta,
        acompananteNombre: acompananteNombre || undefined,
        acompananteParentesco: acompananteParentesco || undefined,
        testigoNombre: testigoNombre || undefined,
        firmaBase64: firma || undefined,
      });
      setExito(`Consentimiento "${seleccion.nombre}" registrado${firma ? " con firma manuscrita" : ""}`);
      setSeleccion(null);
      setFirma(null);
      setAcompananteNombre("");
      setAcompananteParentesco("");
      setTestigoNombre("");
      cargarFirmados();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error registrando el consentimiento");
    }
  }

  return (
    <div>
      <div className="tarjeta">
        <h2>📝 Firmar consentimiento informado</h2>
        <div className="campo" style={{ maxWidth: "520px" }}>
          <label>Seleccione el consentimiento</label>
          <select
            value={seleccion?.id ?? ""}
            onChange={(e) => { setSeleccion(plantillas.find((p) => p.id === e.target.value) ?? null); setExito(""); }}
          >
            <option value="">Seleccione...</option>
            {plantillas.map((p) => (
              <option key={p.id} value={p.id}>{p.nombre}</option>
            ))}
          </select>
        </div>

        {seleccion && (
          <div style={{ marginTop: "1rem" }}>
            <div style={{ border: "1px solid var(--borde)", borderRadius: "8px", padding: "1rem", background: "#f8fafc", fontSize: "0.88rem", whiteSpace: "pre-wrap", maxHeight: "260px", overflowY: "auto" }}>
              {textoPreview()}
            </div>

            <div className="form-grid" style={{ marginTop: "1rem" }}>
              <div className="campo">
                <label>¿El paciente acepta el consentimiento?</label>
                <select value={acepta ? "si" : "no"} onChange={(e) => setAcepta(e.target.value === "si")}>
                  <option value="si">SÍ acepta</option>
                  <option value="no">NO acepta</option>
                </select>
              </div>
              <div className="campo">
                <label>Acompañante (opcional)</label>
                <input value={acompananteNombre} onChange={(e) => setAcompananteNombre(e.target.value)} placeholder="Nombre completo" />
              </div>
              <div className="campo">
                <label>Parentesco del acompañante</label>
                <input value={acompananteParentesco} onChange={(e) => setAcompananteParentesco(e.target.value)} placeholder="Ej: Madre, cónyuge" />
              </div>
              <div className="campo">
                <label>Testigo (opcional)</label>
                <input value={testigoNombre} onChange={(e) => setTestigoNombre(e.target.value)} placeholder="Nombre del testigo" />
              </div>
            </div>

            <div style={{ marginTop: "1rem" }}>
              <label style={{ fontSize: "0.85rem", fontWeight: 600 }}>Firma del paciente (opcional — dibuje con el mouse)</label>
              <FirmaCanvas onChange={setFirma} />
            </div>

            <div className="btn-fila">
              <button className="btn btn-primario" onClick={firmar}>✍️ Registrar consentimiento</button>
            </div>
          </div>
        )}
      </div>

      {error && <div className="alerta alerta-error">{error}</div>}
      {exito && <div className="alerta alerta-exito">{exito}</div>}

      <div className="tarjeta">
        <h2>Consentimientos del paciente ({firmados.length})</h2>
        {firmados.length === 0 ? (
          <p className="vacio">Este paciente no tiene consentimientos registrados</p>
        ) : (
          <table className="tabla">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Consentimiento</th>
                <th>Decisión</th>
                <th>Acompañante</th>
                <th>Testigo</th>
                <th>Firma</th>
                <th>Registró</th>
              </tr>
            </thead>
            <tbody>
              {firmados.map((f) => (
                <tr key={f.id}>
                  <td>{new Date(f.fecha).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })}</td>
                  <td>{f.plantilla?.nombre}</td>
                  <td>
                    <span className={`badge ${f.acepta ? "badge-verde" : "badge-rojo"}`}>
                      {f.acepta ? "Aceptó" : "No aceptó"}
                    </span>
                  </td>
                  <td>{f.acompananteNombre ? `${f.acompananteNombre} (${f.acompananteParentesco || "—"})` : "—"}</td>
                  <td>{f.testigoNombre || "—"}</td>
                  <td>
                    {f.firmaBase64 ? (
                      <img src={f.firmaBase64} alt="Firma del paciente" style={{ height: "34px", border: "1px solid var(--borde)", borderRadius: "4px" }} />
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>{f.firmadoPor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
