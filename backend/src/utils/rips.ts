// ============================================================================
// Generador de RIPS JSON - Resolución 2275 de 2023 (MinSalud Colombia)
// NOTA: Esta es una implementación base del MVP. Antes de producción debe
// validarse contra el validador oficial del Ministerio (SISPRO) y ajustarse
// a la estructura completa del anexo técnico vigente.
// ============================================================================
import { Factura, FacturaItem, Paciente, Admision, Convenio, Atencion, Profesional } from "@prisma/client";
import { tipoDocARips, sexoARips } from "./helpers";

interface FacturaCompleta extends Factura {
  paciente: Paciente;
  admision: (Admision & { atenciones: (Atencion & { profesional: Profesional })[] }) | null;
  convenio: Convenio | null;
  items: FacturaItem[];
}

function fechaHoraISO(fecha: Date): string {
  // Formato RIPS: "YYYY-MM-DD HH:MM"
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${fecha.getFullYear()}-${pad(fecha.getMonth() + 1)}-${pad(fecha.getDate())} ${pad(fecha.getHours())}:${pad(fecha.getMinutes())}`;
}

function fechaISO(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

/**
 * Construye el documento RIPS JSON a partir de una factura con su contexto clínico.
 * Estructura: numDocumentoIdObligado (NIT IPS) → usuarios → servicios (consultas, etc.)
 */
export function generarRipsJson(factura: FacturaCompleta, nitIps: string) {
  const p = factura.paciente;
  const atenciones = factura.admision?.atenciones ?? [];

  // Consultas asociadas (desde las atenciones de la admisión)
  const consultas = atenciones.map((a) => {
    const itemConsulta = factura.items.find((i) => i.tipo === "CONSULTA");
    return {
      codPrestador: nitIps,
      fechaInicioAtencion: fechaHoraISO(a.fecha),
      numAutorizacion: "",
      codConsulta: itemConsulta?.codigo || "890201", // CUPS por defecto: consulta de primera vez
      modalidadGrupoServicioTecSal: "01", // 01 = Intramural
      grupoServicios: "01", // 01 = Consulta externa
      codServicio: 301, // 301 = Medicina general (ajustar según especialidad)
      finalidadTecnologiaSalud: a.finalidadConsulta || "44",
      causaMotivoAtencion: a.causaExterna || "13",
      codDiagnosticoPrincipal: a.diagnosticoPrincipal.replace(".", ""),
      codDiagnosticoRelacionado1: a.diagnosticoRel1?.replace(".", "") || null,
      codDiagnosticoRelacionado2: a.diagnosticoRel2?.replace(".", "") || null,
      codDiagnosticoRelacionado3: null,
      tipoDiagnosticoPrincipal: a.tipoDiagnostico || "2",
      tipoDocumentoIdentificacion: "CC",
      numDocumentoIdentificacion: a.profesional.numeroDocumento,
      numFEVPagoModerador: factura.numero,
      vrServicio: itemConsulta?.valorTotal ?? 0,
      conceptoRecaudo: factura.copago > 0 ? "05" : "01",
      valorPagoModerador: factura.copago,
      tipoOPS: "0",
    };
  });

  // Procedimientos
  const procedimientos = factura.items
    .filter((i) => i.tipo === "PROCEDIMIENTO")
    .map((i) => ({
      codPrestador: nitIps,
      fechaInicioAtencion: fechaHoraISO(factura.fecha),
      idMIPRES: null,
      numAutorizacion: "",
      codProcedimiento: i.codigo || "",
      viaIngresoServicioSalud: "02", // 02 = Consulta externa
      modalidadGrupoServicioTecSal: "01",
      grupoServicios: "02",
      codServicio: null,
      finalidadTecnologiaSalud: "44",
      tipoDocumentoIdentificacion: "CC",
      numDocumentoIdentificacion: atenciones[0]?.profesional.numeroDocumento || "",
      codDiagnosticoPrincipal: atenciones[0]?.diagnosticoPrincipal.replace(".", "") || "",
      codDiagnosticoRelacionado: null,
      codComplicacion: null,
      vrServicio: i.valorTotal,
      tipoPagoModerador: "0",
      valorPagoModerador: 0,
      numFEVPagoModerador: null,
    }));

  const usuario = {
    tipoDocumentoIdentificacion: tipoDocARips(p.tipoDocumento),
    numDocumentoIdentificacion: p.numeroDocumento,
    tipoUsuario: mapearTipoUsuario(p.regimen),
    fechaNacimiento: fechaISO(p.fechaNacimiento),
    codSexo: sexoARips(p.sexo),
    codPaisResidencia: "170", // Colombia
    codMunicipioResidencia: null, // TODO: agregar código DANE del municipio
    codZonaTerritorialResidencia: "01", // 01 = Urbana, 02 = Rural
    incapacidad: atenciones.some((a) => (a.incapacidadDias ?? 0) > 0) ? "SI" : "NO",
    consecutivo: factura.admision?.consecutivo ?? 1,
    codPaisOrigen: "170",
    servicios: {
      consultas,
      procedimientos,
      urgencias: [],
      hospitalizacion: [],
      recienNacidos: [],
      medicamentos: [],
      otrosServicios: [],
    },
  };

  return {
    numDocumentoIdObligado: nitIps,
    numFactura: factura.numero,
    tipoNota: null,
    numNota: null,
    usuarios: [usuario],
  };
}

function mapearTipoUsuario(regimen: string): string {
  // 01 Contributivo, 02 Subsidiado, 04 Particular, 05 Otro
  const mapa: Record<string, string> = {
    CONTRIBUTIVO: "01",
    SUBSIDIADO: "02",
    ESPECIAL: "03",
    PARTICULAR: "04",
  };
  return mapa[regimen] || "04";
}
