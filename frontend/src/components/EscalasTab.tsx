import { useEffect, useState } from "react";
import { api } from "../api";
import type { EscalaDefinicion, EscalaAplicada } from "../types";

interface Props {
  admisionId: string;
}

/** Pestaña de escalas clínicas: aplica escalas valoradas y muestra su historial */
export default function EscalasTab({ admisionId }: Props) {
  const [escalas, setEscalas] = useState<EscalaDefinicion[]>([]);
  const [seleccion, setSeleccion] = useState<EscalaDefinicion | null>(null);
  const [respuestas, setRespuestas] = useState<Record<string, number>>({});
  const [aplicadas, setAplicadas] = useState<EscalaAplicada[]>([]);
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");

  useEffect(() => {
    api.get<EscalaDefinicion[]>("/api/escalas").then(setEscalas).catch((e) => setError(e.message));
  }, []);

  async function cargarAplicadas() {
    try {
      setAplicadas(await api.get<EscalaAplicada[]>(`/api/escalas/aplicadas?admisionId=${admisionId}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error cargando escalas aplicadas");
    }
  }

  useEffect(() => {
    cargarAplicadas();
  }, [admisionId]);

  function elegirEscala(codigo: string) {
    setSeleccion(escalas.find((e) => e.codigo === codigo) ?? null);
    setRespuestas({});
    setExito("");
    setError("");
  }

  // Puntaje en vivo (solo referencia visual; el servidor lo recalcula al guardar)
  const puntajeVivo = seleccion
    ? seleccion.preguntasJson.reduce((s, p) => s + (respuestas[String(p.id)] ?? 0), 0)
    : 0;
  const interpretacionViva = seleccion
    ? seleccion.interpretacionJson.find((r) => puntajeVivo >= r.min && puntajeVivo <= r.max)?.etiqueta
    : undefined;
  const completas = seleccion ? seleccion.preguntasJson.every((p) => respuestas[String(p.id)] !== undefined) : false;

  async function guardar() {
    if (!seleccion) return;
    setError("");
    setExito("");
    try {
      await api.post("/api/escalas/aplicar", {
        admisionId,
        codigoEscala: seleccion.codigo,
        respuestas,
      });
      setExito(`Escala ${seleccion.nombre} guardada: ${puntajeVivo} puntos — ${interpretacionViva}`);
      setSeleccion(null);
      setRespuestas({});
      cargarAplicadas();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error guardando la escala");
    }
  }

  return (
    <div>
      <div className="tarjeta">
        <h2>🧠 Aplicar escala clínica</h2>
        <div className="campo" style={{ maxWidth: "500px" }}>
          <label>Seleccione la escala valorada</label>
          <select value={seleccion?.codigo ?? ""} onChange={(e) => elegirEscala(e.target.value)}>
            <option value="">Seleccione...</option>
            {escalas.map((e) => (
              <option key={e.codigo} value={e.codigo}>{e.nombre}</option>
            ))}
          </select>
          {seleccion?.descripcion && (
            <small style={{ color: "var(--texto-suave)", marginTop: "0.3rem" }}>{seleccion.descripcion}</small>
          )}
        </div>

        {seleccion && (
          <div style={{ marginTop: "1rem" }}>
            {seleccion.preguntasJson.map((p) => (
              <div key={p.id} style={{ marginBottom: "0.8rem" }}>
                <div style={{ fontSize: "0.9rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                  {p.id}. {p.texto}
                </div>
                <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
                  {p.opciones.map((o) => (
                    <label key={o.valor} style={{ display: "flex", alignItems: "center", gap: "0.3rem", fontSize: "0.88rem", cursor: "pointer" }}>
                      <input
                        type="radio"
                        name={`p${p.id}`}
                        checked={respuestas[String(p.id)] === o.valor}
                        onChange={() => setRespuestas({ ...respuestas, [String(p.id)]: o.valor })}
                      />
                      {o.etiqueta}
                    </label>
                  ))}
                </div>
              </div>
            ))}

            <div style={{ display: "flex", alignItems: "center", gap: "1rem", marginTop: "1rem", flexWrap: "wrap" }}>
              <div className="stat" style={{ minWidth: "280px" }}>
                <div className="valor">{puntajeVivo} pts</div>
                <div className="etiqueta">
                  {completas
                    ? `Interpretación: ${interpretacionViva}`
                    : "Responda todas las preguntas para ver la interpretación"}
                </div>
              </div>
              <button className="btn btn-primario" disabled={!completas} onClick={guardar}>
                💾 Guardar escala en la historia
              </button>
            </div>
          </div>
        )}
      </div>

      {error && <div className="alerta alerta-error">{error}</div>}
      {exito && <div className="alerta alerta-exito">{exito}</div>}

      <div className="tarjeta">
        <h2>Escalas aplicadas en esta admisión ({aplicadas.length})</h2>
        {aplicadas.length === 0 ? (
          <p className="vacio">Aún no se han aplicado escalas</p>
        ) : (
          <table className="tabla">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Escala</th>
                <th>Puntaje</th>
                <th>Interpretación</th>
                <th>Aplicada por</th>
              </tr>
            </thead>
            <tbody>
              {aplicadas.map((a) => {
                const esAlerta = /alto|grave|severa/i.test(a.interpretacion);
                return (
                  <tr key={a.id}>
                    <td>{new Date(a.fecha).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })}</td>
                    <td>{a.escala?.nombre ?? a.codigoEscala}</td>
                    <td><strong>{a.puntaje}</strong></td>
                    <td>
                      <span className={`badge ${esAlerta ? "badge-rojo" : "badge-verde"}`}>{a.interpretacion}</span>
                    </td>
                    <td>{a.aplicadaPor}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
