import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { usePermiso } from "../App";
import type { EstadoSala } from "../types";

// Mensajes que rotan en el centro cuando no hay llamado en cartel.
// EDITABLE: la clínica puede cambiar/agregar aquí sus promociones.
const PUBLICIDAD: { icono: string; mensaje: string; detalle?: string }[] = [
  { icono: "🧠", mensaje: "Cuida tu mente como cuidas tu cuerpo", detalle: "La salud mental también es salud" },
  { icono: "💚", mensaje: "Pedir ayuda es un acto de valentía", detalle: "Estamos aquí para acompañarte" },
  { icono: "📅", mensaje: "Agenda tu cita en recepción", detalle: "Psicología · Psiquiatría · Terapia ocupacional" },
  { icono: "🤝", mensaje: "El acompañamiento familiar hace la diferencia", detalle: "Pregunta por nuestro programa familiar" },
  { icono: "🌙", mensaje: "Dormir bien es el primer paso", detalle: "Conversa con nosotros sobre tu descanso" },
  { icono: "⏰", mensaje: "Llegue 10 minutos antes de su cita", detalle: "Así atendemos a todos a tiempo" },
];

/**
 * 📺 PANTALLA DE LA SALA DE ESPERA (TV)
 * Diseño del sistema de turnos: azul marino + teal, Fraunces, vidrio,
 * destello perimetral al llamar y anuncio por voz en español.
 * Dejar abierta en el TV; se actualiza sola cada 2 segundos.
 */
export default function Pantalla() {
  const permitido = usePermiso("ADMIN", "MEDICO", "ENFERMERO", "ADMISIONISTA", "FACTURADOR");
  const [sala, setSala] = useState<EstadoSala | null>(null);
  const [habilitadoVoz, setHabilitadoVoz] = useState(false);
  const [hora, setHora] = useState(new Date());
  const ultimoAnunciado = useRef<string>("");

  // Llamado grande en el centro: se muestra 15 segundos y luego cede el
  // espacio a la publicidad/mensajes motivacionales (como el digiturno original)
  const [llamadoEnCartel, setLlamadoEnCartel] = useState<EstadoSala["actual"]>(null);
  const temporizadorCartel = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [indicePublicidad, setIndicePublicidad] = useState(0);

  // Reloj en vivo
  useEffect(() => {
    const t = setInterval(() => setHora(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Rotación de publicidad cada 8 segundos
  useEffect(() => {
    const t = setInterval(() => setIndicePublicidad((i) => i + 1), 8000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!permitido) return;
    async function consultar() {
      try {
        const data = await api.get<EstadoSala>("/api/turnos/sala/pantalla");
        setSala(data);
        if (data.actual && data.actual.codigo !== ultimoAnunciado.current) {
          ultimoAnunciado.current = data.actual.codigo;
          anunciar(data.actual.codigo, data.actual.nombre, data.actual.consultorio);
          // Mostrar el llamado en grande durante 15 segundos
          setLlamadoEnCartel(data.actual);
          if (temporizadorCartel.current) clearTimeout(temporizadorCartel.current);
          temporizadorCartel.current = setTimeout(() => setLlamadoEnCartel(null), 15_000);
        }
      } catch { /* la pantalla tolera fallos: reintenta en el siguiente ciclo */ }
    }
    consultar();
    const t = setInterval(consultar, 2000);
    return () => clearInterval(t);
  }, [permitido]);

  function anunciar(codigo: string, nombre: string, consultorio: string) {
    if (!habilitadoVoz || !("speechSynthesis" in window)) return;
    const letras = codigo.replace("-", " ").split("").join(" ").replace(/(\d)\s(\d)/g, "$1$2");
    const frase = `Atención. Turno ${letras}. ${nombre}. ${consultorio}.`;
    const voz = new SpeechSynthesisUtterance(frase);
    voz.lang = "es-CO";
    voz.rate = 0.9;
    window.speechSynthesis.speak(voz);
  }

  if (!permitido) {
    return <div className="alerta alerta-error">⛔ Inicie sesión en el sistema para ver la pantalla.</div>;
  }

  const fechaLarga = hora.toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const hayLlamado = !!llamadoEnCartel;

  return (
    <div className="pantalla-tv" data-llamando={hayLlamado}>
      {/* Controles (aparecen al pasar el mouse) */}
      <div className="tv-controles">
        <button
          className={habilitadoVoz ? "activo" : ""}
          onClick={() => {
            setHabilitadoVoz(true);
            if ("speechSynthesis" in window) {
              const prueba = new SpeechSynthesisUtterance("Sistema de turnos activado");
              prueba.lang = "es-CO";
              window.speechSynthesis.speak(prueba);
            }
          }}
        >
          {habilitadoVoz ? "🔊 Voz activada" : "🔊 Activar voz"}
        </button>
        <button onClick={() => document.documentElement.requestFullscreen?.()}>⛶ Pantalla completa</button>
      </div>

      {/* Encabezado institucional */}
      <header className="tv-encabezado">
        <div className="tv-marca">
          <div>
            <strong className="tv-marca-nombre">HIS <span style={{ color: "var(--teal-luz)" }}>Clínica</span></strong>
            <small className="tv-marca-sub">Sala de espera — Turnos de atención</small>
          </div>
        </div>
        <div className="tv-derecha">
          <div className="tv-chip">
            <span className="tv-chip-latido" aria-hidden="true" />
            En línea
          </div>
          <div className="tv-chip">
            <strong>{sala?.enEspera ?? 0}</strong> en espera
          </div>
          <div className="tv-reloj">
            <div className="tv-reloj-hora">{hora.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" })}</div>
            <div className="tv-reloj-fecha">{fechaLarga}</div>
          </div>
        </div>
      </header>

      {/* Cuerpo: últimos llamados (izquierda) + llamado actual (derecha) */}
      <main className="tv-cuerpo">
        <aside className="tv-panel">
          <h2 className="tv-panel-titulo">Últimos llamados</h2>
          {(sala?.ultimos ?? []).length === 0 ? (
            <p style={{ color: "#9fb3c6", fontSize: "0.95rem" }}>Esperando el primer llamado…</p>
          ) : (
            <ol className="tv-lista">
              {sala!.ultimos.map((t) => (
                <li key={t.codigo + t.llamadoAt} className={`tv-lista-item ${t.estado === "ATENDIDO" ? "atendido" : ""}`}>
                  <span className="codigo">{t.codigo}</span>
                  <span className="nombre">{t.nombre}</span>
                  <span className="lugar">{t.consultorio || "—"}</span>
                </li>
              ))}
            </ol>
          )}
        </aside>

        <section className="tv-escenario">
          {llamadoEnCartel ? (
            <div className="tv-llamado-card" key={llamadoEnCartel.codigo + llamadoEnCartel.llamadoAt}>
              <p className="tv-llamado-label">Atención a</p>
              <div className="tv-llamado-codigo">{llamadoEnCartel.codigo}</div>
              <div className="tv-llamado-nombre">{llamadoEnCartel.nombre}</div>
              <div className="tv-llamado-lugar">{llamadoEnCartel.consultorio}</div>
            </div>
          ) : (
            <div className="tv-publicidad" key={indicePublicidad}>
              <div className="tv-publicidad-icono">{PUBLICIDAD[indicePublicidad % PUBLICIDAD.length].icono}</div>
              <div className="tv-publicidad-msg">{PUBLICIDAD[indicePublicidad % PUBLICIDAD.length].mensaje}</div>
              {PUBLICIDAD[indicePublicidad % PUBLICIDAD.length].detalle && (
                <div className="tv-publicidad-detalle">{PUBLICIDAD[indicePublicidad % PUBLICIDAD.length].detalle}</div>
              )}
              <div className="tv-publicidad-marca">HIS Clínica</div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
