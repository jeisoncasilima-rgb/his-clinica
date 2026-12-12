// Tipos compartidos con el backend (simplificados para el frontend)

export interface UsuarioSesion {
  id: string;
  email: string;
  nombreCompleto: string;
  rol: "ADMIN" | "MEDICO" | "ENFERMERO" | "ADMISIONISTA" | "FACTURADOR";
  profesionalId?: string | null;
}

export interface Paciente {
  id: string;
  tipoDocumento: string;
  numeroDocumento: string;
  primerNombre: string;
  segundoNombre?: string;
  primerApellido: string;
  segundoApellido?: string;
  fechaNacimiento: string;
  sexo: string;
  telefono?: string;
  telefono2?: string;
  ocupacion?: string;
  etnia?: string;
  acudienteNombre?: string;
  acudienteTelefono?: string;
  acudienteParentesco?: string;
  email?: string;
  direccion?: string;
  ciudad?: string;
  regimen: string;
  eps?: string;
  grupoSanguineo?: string;
  alergias?: string;
  admisiones?: Admision[];
  citas?: Cita[];
}

export interface Profesional {
  id: string;
  numeroDocumento: string;
  nombres: string;
  apellidos: string;
  registroMedico?: string;
  especialidad?: string;
  firmaBase64?: string;
}

export type TipoReferencia = "REFERENCIA" | "CONTRAREFERENCIA";

export interface Referencia {
  id: string;
  pacienteId: string;
  admisionId?: string;
  tipo: TipoReferencia;
  institucion: string;
  servicio?: string;
  motivo: string;
  resumenClinico: string;
  diagnostico: string;
  recomendaciones?: string;
  profesionalNombre: string;
  fecha: string;
}

export interface Cita {
  id: string;
  pacienteId: string;
  profesionalId: string;
  fechaHora: string;
  duracionMin: number;
  motivo?: string;
  estado: "PROGRAMADA" | "CONFIRMADA" | "ATENDIDA" | "CANCELADA" | "NO_ASISTIO";
  paciente?: Paciente;
  profesional?: Profesional;
}

export interface Cama {
  id: string;
  habitacion: string;
  numero: string;
  estado: "DISPONIBLE" | "OCUPADA" | "MANTENIMIENTO";
  admisionActual?: Admision | null;
}

export interface Admision {
  id: string;
  consecutivo: number;
  pacienteId: string;
  tipo: "CONSULTA_EXTERNA" | "URGENCIAS" | "HOSPITALIZACION";
  fechaIngreso: string;
  fechaEgreso?: string;
  camaId?: string;
  estado: "ACTIVA" | "EGRESADA" | "CANCELADA";
  hcCerrada?: boolean;
  fechaCierreHC?: string;
  motivoIngreso?: string;
  diagnosticoIngreso?: string;
  paciente?: Paciente;
  cama?: Cama;
}

export interface Atencion {
  id: string;
  admisionId: string;
  profesionalId: string;
  fecha: string;
  motivoConsulta: string;
  enfermedadActual: string;
  diagnosticoPrincipal: string;
  diagnosticoRel1?: string;
  diagnosticoRel2?: string;
  planManejo?: string;
  incapacidadDias?: number;
  profesional?: Profesional;
  formulas?: Formula[];
}

export interface Formula {
  id: string;
  medicamento: string;
  esPos: boolean;
  dosis: string;
  frecuencia: string;
  duracionDias: number;
  cantidad: number;
}

export interface Convenio {
  id: string;
  nombre: string;
  entidad: string;
  manual: string;
  porcentaje: number;
  tarifas?: Tarifa[];
}

export interface Tarifa {
  id: string;
  codigoCups: string;
  descripcion: string;
  precioBase: number;
}

export interface FacturaItem {
  id?: string;
  tipo: string;
  codigo?: string;
  descripcion: string;
  cantidad: number;
  valorUnitario: number;
  valorTotal?: number;
}

export interface Factura {
  id: string;
  numero: string;
  fecha: string;
  estado: "BORRADOR" | "EMITIDA" | "PAGADA" | "ANULADA" | "RADICADA";
  cuentaId?: string;
  copago: number;
  subtotal: number;
  total: number;
  paciente?: Paciente;
  convenio?: Convenio;
  items?: FacturaItem[];
}

export interface Cie10 {
  codigo: string;
  descripcion: string;
}

// ---- Sprint 3: escalas, notas, consentimientos, auditoría ----

export interface OpcionEscala {
  valor: number;
  etiqueta: string;
}

export interface PreguntaEscala {
  id: number;
  texto: string;
  opciones: OpcionEscala[];
}

export interface EscalaDefinicion {
  id: string;
  codigo: string;
  nombre: string;
  descripcion?: string;
  preguntasJson: PreguntaEscala[];
  interpretacionJson: { min: number; max: number; etiqueta: string }[];
}

export interface EscalaAplicada {
  id: string;
  admisionId: string;
  codigoEscala: string;
  escala?: { nombre: string; descripcion?: string };
  respuestasJson: Record<string, number>;
  puntaje: number;
  interpretacion: string;
  aplicadaPor: string;
  fecha: string;
}

export type TipoNota =
  | "ENFERMERIA" | "PSICOLOGIA" | "TERAPIA_OCUPACIONAL" | "TRABAJO_SOCIAL"
  | "NUTRICION" | "FISIOTERAPIA" | "PSICHIATRIA" | "OTRO";

export interface NotaProfesional {
  id: string;
  admisionId: string;
  tipo: TipoNota;
  autorNombre: string;
  autorRol?: string;
  contenido: string;
  fecha: string;
}

export interface ConsentimientoPlantilla {
  id: string;
  nombre: string;
  texto: string;
}

export interface ConsentimientoFirmado {
  id: string;
  pacienteId: string;
  admisionId?: string;
  plantillaId: string;
  plantilla?: ConsentimientoPlantilla;
  acepta: boolean;
  acompananteNombre?: string;
  acompananteParentesco?: string;
  testigoNombre?: string;
  firmaBase64?: string;
  firmadoPor: string;
  fecha: string;
}

// ---- Sprint 5: cartera, glosas, copagos, indicadores ----

export interface CuentaCobro {
  id: string;
  numero: string;
  convenioId?: string;
  convenio?: { nombre: string };
  entidad: string;
  fechaRadicacion: string;
  valorRadicado: number;
  valorGlosado: number;
  valorAceptado: number;
  valorPagado: number;
  estado: "RADICADA" | "EN_ESTUDIO" | "GLOSADA" | "PAGADA" | "CERRADA";
  observaciones?: string;
  facturas?: Factura[];
  glosas?: Glosa[];
  _count?: { facturas: number; glosas: number };
}

export interface Glosa {
  id: string;
  cuentaId: string;
  facturaId?: string;
  codigoMotivo: string;
  motivo: string;
  valorGlosado: number;
  respuesta?: string;
  valorAceptado?: number;
  estado: "RADICADA" | "RESPONDIDA" | "LEVANTADA" | "PARCIAL" | "ACEPTADA";
  fechaGlosa: string;
  fechaRespuesta?: string;
}

export interface CarteraResumen {
  entidad: string;
  radicado: number;
  glosado: number;
  aceptado: number;
  pagado: number;
  porCobrar: number;
  dias: { d30: number; d60: number; d90: number; mas90: number };
}

export interface Indicadores {
  facturacionPorConvenio: { nombre: string; total: number }[];
  productividadPorMedico: { medico: string; atenciones: number }[];
  ocupacion: { total: number; ocupadas: number; porcentaje: number };
  carteraPorEntidad: { entidad: string; radicado: number; porCobrar: number; glosado: number }[];
  hoy: { citas: number; atenciones: number };
}

// ---- Turnos ----

export interface Turno {
  id: string;
  codigo: string;
  tipo: "SACAR_CITA" | "CITA_MEDICA" | "FACTURACION";
  prioridad: boolean;
  pacienteId?: string;
  paciente?: { primerNombre: string; primerApellido: string; numeroDocumento: string } | null;
  nombreInvitado?: string;
  servicio?: string;
  profesionalId?: string;
  estado: "EN_ESERA" | "LLAMADO" | "ATENDIDO" | "CANCELADO";
  consultorio?: string;
  llamadoAt?: string;
  createdAt: string;
}

export interface EstadoSala {
  actual: { codigo: string; nombre: string; consultorio: string; llamadoAt: string } | null;
  enEspera: number;
  ultimos: { codigo: string; nombre: string; consultorio: string; estado: string; llamadoAt: string }[];
}

export interface AuditoriaLog {
  id: string;
  usuarioNombre: string;
  usuarioEmail?: string;
  rol?: string;
  accion: string;
  entidad: string;
  entidadId?: string;
  detalle?: string;
  ruta?: string;
  createdAt: string;
}

export function contactoPaciente(p?: Paciente): string {
  const tels = [p?.telefono, p?.telefono2].filter(Boolean).join(" / ");
  return tels || "—";
}

export function nombrePaciente(p?: Paciente): string {
  if (!p) return "—";
  return [p.primerNombre, p.segundoNombre, p.primerApellido, p.segundoApellido]
    .filter(Boolean)
    .join(" ");
}

export function edad(fechaNacimiento: string): number {
  const nac = new Date(fechaNacimiento);
  const hoy = new Date();
  let e = hoy.getFullYear() - nac.getFullYear();
  const m = hoy.getMonth() - nac.getMonth();
  if (m < 0 || (m === 0 && hoy.getDate() < nac.getDate())) e--;
  return e;
}
