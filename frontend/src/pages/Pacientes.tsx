import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { usePermiso } from "../App";
import type { Paciente } from "../types";
import { nombrePaciente, edad, contactoPaciente } from "../types";

const FORM_INICIAL = {
  tipoDocumento: "CC",
  numeroDocumento: "",
  primerNombre: "",
  segundoNombre: "",
  primerApellido: "",
  segundoApellido: "",
  fechaNacimiento: "",
  sexo: "MASCULINO",
  telefono: "",
  email: "",
  direccion: "",
  ciudad: "",
  regimen: "PARTICULAR",
  eps: "",
  grupoSanguineo: "",
  alergias: "",
  telefono2: "",
  ocupacion: "",
  etnia: "",
  acudienteNombre: "",
  acudienteTelefono: "",
  acudienteParentesco: "",
};

export default function Pacientes() {
  const navigate = useNavigate();
  const esAdmin = usePermiso("ADMIN");
  const puedeCrear = usePermiso("ADMIN", "ADMISIONISTA");
  const puedeVerHistoria = usePermiso("ADMIN", "MEDICO");
  const [pacientes, setPacientes] = useState<Paciente[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [mostrarForm, setMostrarForm] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState(FORM_INICIAL);
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");
  const [cargando, setCargando] = useState(true);

  async function cargar(q = "") {
    setCargando(true);
    try {
      const data = await api.get<Paciente[]>(`/api/pacientes${q ? `?q=${encodeURIComponent(q)}` : ""}`);
      setPacientes(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error cargando pacientes");
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setExito("");
    try {
      if (editandoId) {
        await api.put(`/api/pacientes/${editandoId}`, form);
        setExito(`Paciente ${form.primerNombre} ${form.primerApellido} actualizado correctamente`);
      } else {
        await api.post("/api/pacientes", form);
        setExito(`Paciente ${form.primerNombre} ${form.primerApellido} registrado correctamente`);
      }
      setForm(FORM_INICIAL);
      setEditandoId(null);
      setMostrarForm(false);
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error guardando");
    }
  }

  function iniciarEdicion(p: Paciente) {
    setEditandoId(p.id);
    setForm({
      tipoDocumento: p.tipoDocumento,
      numeroDocumento: p.numeroDocumento,
      primerNombre: p.primerNombre,
      segundoNombre: p.segundoNombre || "",
      primerApellido: p.primerApellido,
      segundoApellido: p.segundoApellido || "",
      fechaNacimiento: p.fechaNacimiento.slice(0, 10),
      sexo: p.sexo,
      telefono: p.telefono || "",
      email: p.email || "",
      direccion: p.direccion || "",
      ciudad: p.ciudad || "",
      regimen: p.regimen,
      eps: p.eps || "",
      grupoSanguineo: p.grupoSanguineo || "",
      alergias: p.alergias || "",
      telefono2: p.telefono2 || "",
      ocupacion: p.ocupacion || "",
      etnia: p.etnia || "",
      acudienteNombre: p.acudienteNombre || "",
      acudienteTelefono: p.acudienteTelefono || "",
      acudienteParentesco: p.acudienteParentesco || "",
    });
    setMostrarForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function eliminar(p: Paciente) {
    if (!confirm(`¿Desactivar a ${nombrePaciente(p)}?\n\nNo se borra su historia clínica, solo se oculta de las búsquedas.`)) return;
    setError("");
    try {
      await api.delete(`/api/pacientes/${p.id}`);
      setExito(`Paciente ${nombrePaciente(p)} desactivado`);
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error eliminando");
    }
  }

  function cancelarForm() {
    setMostrarForm(false);
    setEditandoId(null);
    setForm(FORM_INICIAL);
  }

  const set = (campo: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [campo]: e.target.value });

  return (
    <div>
      <h1>Pacientes</h1>
      <p className="descripcion">Registro y búsqueda de pacientes de la clínica</p>

      {error && <div className="alerta alerta-error">{error}</div>}
      {exito && <div className="alerta alerta-exito">{exito}</div>}

      <div className="barra-acciones">
        <input
          type="search"
          placeholder="🔍 Buscar por documento, nombre o apellido..."
          style={{ minWidth: "320px" }}
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && cargar(busqueda)}
        />
        <button className="btn btn-secundario" onClick={() => cargar(busqueda)}>Buscar</button>
        {puedeCrear && (
          <button className="btn btn-primario" onClick={() => { setMostrarForm(!mostrarForm); if (mostrarForm) cancelarForm(); }}>
            {mostrarForm ? "✕ Cancelar" : "+ Nuevo paciente"}
          </button>
        )}
      </div>

      {mostrarForm && (
        <div className="tarjeta">
          <h2>{editandoId ? "✏️ Editar paciente" : "Registrar paciente"}</h2>
          <form onSubmit={guardar}>
            <div className="form-grid">
              <div className="campo">
                <label>Tipo de documento *</label>
                <select value={form.tipoDocumento} onChange={set("tipoDocumento")}>
                  <option value="CC">Cédula de ciudadanía</option>
                  <option value="TI">Tarjeta de identidad</option>
                  <option value="CE">Cédula de extranjería</option>
                  <option value="RC">Registro civil</option>
                  <option value="PA">Pasaporte</option>
                  <option value="MS">Menor sin identificación</option>
                  <option value="AS">Adulto sin identificación</option>
                </select>
              </div>
              <div className="campo">
                <label>Número de documento *</label>
                <input value={form.numeroDocumento} onChange={set("numeroDocumento")} required />
              </div>
              <div className="campo">
                <label>Primer nombre *</label>
                <input value={form.primerNombre} onChange={set("primerNombre")} required />
              </div>
              <div className="campo">
                <label>Segundo nombre</label>
                <input value={form.segundoNombre} onChange={set("segundoNombre")} />
              </div>
              <div className="campo">
                <label>Primer apellido *</label>
                <input value={form.primerApellido} onChange={set("primerApellido")} required />
              </div>
              <div className="campo">
                <label>Segundo apellido</label>
                <input value={form.segundoApellido} onChange={set("segundoApellido")} />
              </div>
              <div className="campo">
                <label>Fecha de nacimiento *</label>
                <input type="date" value={form.fechaNacimiento} onChange={set("fechaNacimiento")} required />
              </div>
              <div className="campo">
                <label>Sexo *</label>
                <select value={form.sexo} onChange={set("sexo")}>
                  <option value="MASCULINO">Masculino</option>
                  <option value="FEMENINO">Femenino</option>
                  <option value="OTRO">Otro</option>
                </select>
              </div>
              <div className="campo">
                <label>Teléfono</label>
                <input value={form.telefono} onChange={set("telefono")} />
              </div>
              <div className="campo">
                <label>Correo electrónico</label>
                <input type="email" value={form.email} onChange={set("email")} />
              </div>
              <div className="campo">
                <label>Dirección</label>
                <input value={form.direccion} onChange={set("direccion")} />
              </div>
              <div className="campo">
                <label>Ciudad / Municipio</label>
                <input value={form.ciudad} onChange={set("ciudad")} />
              </div>
              <div className="campo">
                <label>Régimen *</label>
                <select value={form.regimen} onChange={set("regimen")}>
                  <option value="CONTRIBUTIVO">Contributivo</option>
                  <option value="SUBSIDIADO">Subsidiado</option>
                  <option value="ESPECIAL">Especial</option>
                  <option value="PARTICULAR">Particular</option>
                </select>
              </div>
              <div className="campo">
                <label>EPS</label>
                <input value={form.eps} onChange={set("eps")} placeholder="Nombre de la EPS" />
              </div>
              <div className="campo">
                <label>Grupo sanguíneo</label>
                <select value={form.grupoSanguineo} onChange={set("grupoSanguineo")}>
                  <option value="">—</option>
                  {["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
              <div className="campo ancho-completo">
                <label>Alergias</label>
                <textarea value={form.alergias} onChange={set("alergias")} placeholder="Ej: Penicilina, sulfas..." />
              </div>
              <div className="campo">
                <label>Teléfono 2</label>
                <input value={form.telefono2} onChange={set("telefono2")} />
              </div>
              <div className="campo">
                <label>Ocupación</label>
                <input value={form.ocupacion} onChange={set("ocupacion")} placeholder="Ej: Estudiante, ama de casa..." />
              </div>
              <div className="campo">
                <label>Etnia</label>
                <select value={form.etnia} onChange={set("etnia")}>
                  <option value="">No aplica / no declara</option>
                  <option>Mestizo</option>
                  <option>Blanco</option>
                  <option>Afrodescendiente</option>
                  <option>Indígena</option>
                  <option>ROM / Gitano</option>
                  <option>Palenquero</option>
                  <option>Raizal</option>
                </select>
              </div>
              <div className="campo">
                <label>Acudiente / responsable</label>
                <input value={form.acudienteNombre} onChange={set("acudienteNombre")} placeholder="Nombre completo" />
              </div>
              <div className="campo">
                <label>Teléfono del acudiente</label>
                <input value={form.acudienteTelefono} onChange={set("acudienteTelefono")} />
              </div>
              <div className="campo">
                <label>Parentesco del acudiente</label>
                <input value={form.acudienteParentesco} onChange={set("acudienteParentesco")} placeholder="Ej: Madre, cónyuge" />
              </div>
            </div>
            <div className="btn-fila">
              <button type="submit" className="btn btn-primario">
                {editandoId ? "Guardar cambios" : "Guardar paciente"}
              </button>
              <button type="button" className="btn btn-secundario" onClick={cancelarForm}>Cancelar</button>
            </div>
          </form>
        </div>
      )}

      <div className="tarjeta">
        <h2>Lista de pacientes ({pacientes.length})</h2>
        {cargando ? (
          <p className="cargando">Cargando...</p>
        ) : pacientes.length === 0 ? (
          <p className="vacio">No se encontraron pacientes</p>
        ) : (
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Documento</th>
                  <th>Nombre completo</th>
                  <th>Edad</th>
                  <th>Sexo</th>
                  <th>Régimen</th>
                  <th>EPS</th>
                  <th>Contacto</th>
                  {esAdmin && <th>Acciones</th>}
                  {puedeVerHistoria && <th>Historia</th>}
                </tr>
              </thead>
              <tbody>
                {pacientes.map((p) => (
                  <tr key={p.id}>
                    <td><strong>{p.tipoDocumento}</strong> {p.numeroDocumento}</td>
                    <td>{nombrePaciente(p)}</td>
                    <td>{edad(p.fechaNacimiento)} años</td>
                    <td>{p.sexo}</td>
                    <td><span className="badge badge-azul">{p.regimen}</span></td>
                    <td>{p.eps || "—"}</td>
                    <td>{contactoPaciente(p)}</td>
                    {esAdmin && (
                      <td>
                        <button className="btn btn-secundario btn-pequeno" onClick={() => iniciarEdicion(p)}>✏️ Editar</button>{" "}
                        <button className="btn btn-peligro btn-pequeno" onClick={() => eliminar(p)}>🗑️ Eliminar</button>
                      </td>
                    )}
                    {puedeVerHistoria && (
                      <td>
                        <button className="btn btn-teal btn-pequeno" onClick={() => navigate(`/historia/${p.id}`)}>📄 Ver HC</button>
                      </td>
                    )}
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
