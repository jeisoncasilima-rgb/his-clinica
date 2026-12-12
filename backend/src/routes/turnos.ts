// ============================================================================
// Turnos de atención — integración del sistema de turnos al HIS
// Recepción asigna el turno según el motivo de visita; el médico llama al
// siguiente desde la app; la pantalla de la sala anuncia en tiempo real.
// ============================================================================
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { authenticate, requireRole } from "../middleware/auth";
import { registrarAuditoria } from "../lib/auditoria";

export const turnosRouter = Router();
turnosRouter.use(authenticate);

const PREFIJOS: Record<string, string> = {
  SACAR_CITA: "SC",
  CITA_MEDICA: "CM",
  FACTURACION: "FA",
};

/** Siguiente número del día para el prefijo (CM-1, CM-2...; prioridad usa CP-) */
async function siguienteCodigo(tipo: string, prioridad: boolean): Promise<string> {
  const prefijo = prioridad ? "CP" : PREFIJOS[tipo];
  const inicioDia = new Date(); inicioDia.setHours(0, 0, 0, 0);
  const cantidad = await prisma.turno.count({
    where: { codigo: { startsWith: `${prefijo}-` }, createdAt: { gte: inicioDia } },
  });
  return `${prefijo}-${cantidad + 1}`;
}

// GET /api/turnos?estado=EN_ESERA&tipo=CITA_MEDICA&mine=1 — filas de espera
turnosRouter.get("/", async (req, res) => {
  const { estado, tipo, mine } = req.query;
  const where: Record<string, unknown> = {};
  if (estado) where.estado = estado;
  if (tipo) where.tipo = tipo;

  // El médico ve la fila de consulta: los suyos + los generales sin médico asignado
  if (mine === "1" && req.usuario?.rol === "MEDICO" && req.usuario.profesionalId) {
    where.tipo = "CITA_MEDICA";
    where.estado = estado ?? "EN_ESERA";
    where.OR = [{ profesionalId: null }, { profesionalId: req.usuario.profesionalId }];
  }

  const turnos = await prisma.turno.findMany({
    where,
    include: {
      paciente: { select: { primerNombre: true, primerApellido: true, numeroDocumento: true } },
    },
    orderBy: [{ prioridad: "desc" }, { createdAt: "asc" }],
    take: 50,
  });
  res.json(turnos);
});

// POST /api/turnos — recepción asigna el turno
const crearSchema = z.object({
  tipo: z.enum(["SACAR_CITA", "CITA_MEDICA", "FACTURACION"]),
  prioridad: z.boolean().default(false),
  pacienteId: z.string().optional(),
  nombreInvitado: z.string().optional(),
  servicio: z.string().optional(),
  profesionalId: z.string().optional(),
});

turnosRouter.post("/", requireRole("ADMIN", "ADMISIONISTA"), async (req, res) => {
  const parsed = crearSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos inválidos", detalles: parsed.error.flatten() });
    return;
  }
  if (!parsed.data.pacienteId && !parsed.data.nombreInvitado) {
    res.status(400).json({ error: "Indique el paciente registrado o el nombre de la persona" });
    return;
  }

  const codigo = await siguienteCodigo(parsed.data.tipo, parsed.data.prioridad);
  const turno = await prisma.turno.create({
    data: { ...parsed.data, codigo },
    include: { paciente: { select: { primerNombre: true, primerApellido: true } } },
  });

  const nombre = turno.paciente
    ? `${turno.paciente.primerNombre} ${turno.paciente.primerApellido}`
    : turno.nombreInvitado;
  registrarAuditoria(req, "CREAR", "TURNO", turno.id,
    `Turno ${codigo} (${parsed.data.tipo}) para ${nombre ?? "visitante"}`);

  res.status(201).json(turno);
});

// POST /api/turnos/:id/llamar — llama al paciente (suena en la pantalla de la sala)
turnosRouter.post("/:id/llamar", requireRole("ADMIN", "ADMISIONISTA", "MEDICO", "ENFERMERO"), async (req, res) => {
  const consultorio = req.body?.consultorio || "Consultorio 1";
  try {
    const turno = await prisma.turno.update({
      where: { id: req.params.id },
      data: { estado: "LLAMADO", llamadoAt: new Date(), consultorio },
      include: { paciente: { select: { primerNombre: true, primerApellido: true, numeroDocumento: true } } },
    });
    const nombre = turno.paciente
      ? `${turno.paciente.primerNombre} ${turno.paciente.primerApellido}`
      : turno.nombreInvitado;
    registrarAuditoria(req, "LLAMAR", "TURNO", turno.id, `Turno ${turno.codigo} llamado a ${consultorio} (${nombre ?? "visitante"})`);
    res.json(turno);
  } catch {
    res.status(404).json({ error: "Turno no encontrado" });
  }
});

// POST /api/turnos/:id/atender — marca la atención como terminada
turnosRouter.post("/:id/atender", requireRole("ADMIN", "ADMISIONISTA", "MEDICO", "ENFERMERO"), async (req, res) => {
  try {
    const turno = await prisma.turno.update({
      where: { id: req.params.id },
      data: { estado: "ATENDIDO", atendidoAt: new Date() },
    });
    res.json(turno);
  } catch {
    res.status(404).json({ error: "Turno no encontrado" });
  }
});

turnosRouter.post("/:id/cancelar", requireRole("ADMIN", "ADMISIONISTA"), async (req, res) => {
  try {
    const turno = await prisma.turno.update({ where: { id: req.params.id }, data: { estado: "CANCELADO" } });
    registrarAuditoria(req, "MODIFICAR", "TURNO", turno.id, `Turno ${turno.codigo} cancelado`);
    res.json(turno);
  } catch {
    res.status(404).json({ error: "Turno no encontrado" });
  }
});

// POST /api/turnos/:id/crear-admision — el médico inicia atención clínica desde el turno
turnosRouter.post("/:id/crear-admision", requireRole("ADMIN", "MEDICO"), async (req, res) => {
  const turno = await prisma.turno.findUnique({ where: { id: req.params.id }, include: { paciente: true } });
  if (!turno) {
    res.status(404).json({ error: "Turno no encontrado" });
    return;
  }
  if (!turno.pacienteId) {
    res.status(409).json({ error: "Este turno no tiene paciente registrado. Regístrelo primero en Pacientes." });
    return;
  }
  if (turno.estado === "ATENDIDO") {
    res.status(409).json({ error: "Este turno ya fue atendido" });
    return;
  }

  const admision = await prisma.admision.create({
    data: {
      pacienteId: turno.pacienteId,
      tipo: "CONSULTA_EXTERNA",
      viaIngreso: "Turno",
      motivoIngreso: turno.servicio || `Turno ${turno.codigo}`,
    },
  });
  await prisma.turno.update({ where: { id: turno.id }, data: { estado: "ATENDIDO", atendidoAt: new Date() } });

  registrarAuditoria(req, "CREAR", "ADMISION", admision.id, `Ingreso #${admision.consecutivo} desde turno ${turno.codigo}`);
  res.status(201).json(admision);
});

// GET /api/turnos/sala/pantalla — estado para la TV de la sala de espera
turnosRouter.get("/sala/pantalla", async (_req, res) => {
  const hoyInicio = new Date(); hoyInicio.setHours(0, 0, 0, 0);

  const [llamados, enEspera] = await Promise.all([
    prisma.turno.findMany({
      where: { estado: { in: ["LLAMADO", "ATENDIDO"] }, createdAt: { gte: hoyInicio } },
      include: { paciente: { select: { primerNombre: true, primerApellido: true } } },
      orderBy: { llamadoAt: "desc" },
      take: 6,
    }),
    prisma.turno.count({ where: { estado: "EN_ESERA" } }),
  ]);

  // El llamado actual es el más reciente en estado LLAMADO (menos de 40 segundos)
  const actual = llamados.find(
    (t) => t.estado === "LLAMADO" && t.llamadoAt && Date.now() - new Date(t.llamadoAt).getTime() < 40_000
  ) ?? null;

  const nombreDe = (t: { paciente?: { primerNombre: string; primerApellido: string } | null; nombreInvitado?: string | null }) =>
    t.paciente ? `${t.paciente.primerNombre} ${t.paciente.primerApellido}` : t.nombreInvitado;

  res.json({
    actual: actual ? { codigo: actual.codigo, nombre: nombreDe(actual), consultorio: actual.consultorio, llamadoAt: actual.llamadoAt } : null,
    enEspera,
    ultimos: llamados.slice(0, 5).map((t) => ({
      codigo: t.codigo, nombre: nombreDe(t), consultorio: t.consultorio, estado: t.estado, llamadoAt: t.llamadoAt,
    })),
  });
});
