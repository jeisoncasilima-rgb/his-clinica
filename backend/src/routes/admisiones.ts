import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { authenticate, requireRole } from "../middleware/auth";
import { registrarAuditoria } from "../lib/auditoria";
import { nombreCompletoPaciente } from "../utils/helpers";

export const admisionesRouter = Router();
admisionesRouter.use(authenticate);

const admisionSchema = z.object({
  pacienteId: z.string().min(1),
  tipo: z.enum(["CONSULTA_EXTERNA", "URGENCIAS", "HOSPITALIZACION"]),
  camaId: z.string().optional(), // Requerido si HOSPITALIZACION
  viaIngreso: z.string().optional(),
  diagnosticoIngreso: z.string().optional(),
  motivoIngreso: z.string().optional(),
  observaciones: z.string().optional(),
});

// GET /api/admisiones?estado=ACTIVA&tipo=HOSPITALIZACION
admisionesRouter.get("/", async (req, res) => {
  const { estado, tipo } = req.query;
  const admisiones = await prisma.admision.findMany({
    where: {
      ...(estado && { estado: estado as never }),
      ...(tipo && { tipo: tipo as never }),
    },
    include: { paciente: true, cama: true },
    orderBy: { fechaIngreso: "desc" },
    take: 100,
  });
  res.json(admisiones);
});

admisionesRouter.get("/:id", async (req, res) => {
  const admision = await prisma.admision.findUnique({
    where: { id: req.params.id },
    include: {
      paciente: true,
      cama: true,
      atenciones: {
        include: { profesional: true, formulas: true },
        orderBy: { fecha: "desc" },
      },
    },
  });
  if (!admision) {
    res.status(404).json({ error: "Admisión no encontrada" });
    return;
  }
  res.json(admision);
});

// Crear admisión: recepción/admin, y médico (al iniciar atención desde su agenda)
admisionesRouter.post("/", requireRole("ADMIN", "ADMISIONISTA", "MEDICO"), async (req, res) => {
  const parsed = admisionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos inválidos", detalles: parsed.error.flatten() });
    return;
  }

  if (parsed.data.tipo === "HOSPITALIZACION") {
    if (!parsed.data.camaId) {
      res.status(400).json({ error: "Debe asignar una cama para hospitalización" });
      return;
    }
    const cama = await prisma.cama.findUnique({ where: { id: parsed.data.camaId } });
    if (!cama || cama.estado !== "DISPONIBLE") {
      res.status(409).json({ error: "La cama seleccionada no está disponible" });
      return;
    }
  }

  // Crear admisión y ocupar cama en una transacción
  const admision = await prisma.$transaction(async (tx) => {
    const nueva = await tx.admision.create({
      data: parsed.data,
      include: { paciente: true, cama: true },
    });
    if (parsed.data.camaId) {
      await tx.cama.update({
        where: { id: parsed.data.camaId },
        data: { estado: "OCUPADA" },
      });
    }
    return nueva;
  });

  registrarAuditoria(req, "CREAR", "ADMISION", admision.id,
    `Ingreso #${admision.consecutivo} (${parsed.data.tipo}) — ${nombreCompletoPaciente(admision.paciente)}`);

  res.status(201).json(admision);
});

// CERRAR historia clínica: a partir de aquí la admisión no admite más registros
admisionesRouter.post("/:id/cerrar-hc", requireRole("ADMIN", "MEDICO"), async (req, res) => {
  try {
    const admision = await prisma.admision.update({
      where: { id: req.params.id },
      data: {
        hcCerrada: true,
        fechaCierreHC: new Date(),
        cerradaPorId: req.usuario!.usuarioId,
      },
      include: { paciente: true },
    });
    registrarAuditoria(req, "CERRAR_HC", "ADMISION", admision.id,
      `Historia clínica cerrada — ${nombreCompletoPaciente(admision.paciente)} (admisión #${admision.consecutivo})`);
    res.json(admision);
  } catch {
    res.status(404).json({ error: "Admisión no encontrada" });
  }
});

// Egreso del paciente (cierra admisión y libera cama): recepción y admin
admisionesRouter.post("/:id/egreso", requireRole("ADMIN", "ADMISIONISTA"), async (req, res) => {
  try {
    const admision = await prisma.$transaction(async (tx) => {
      const actual = await tx.admision.findUnique({ where: { id: req.params.id } });
      if (!actual) throw new Error("NOT_FOUND");
      if (actual.estado !== "ACTIVA") throw new Error("NO_ACTIVA");

      const egresada = await tx.admision.update({
        where: { id: req.params.id },
        data: {
          estado: "EGRESADA",
          fechaEgreso: new Date(),
          observaciones: req.body?.observaciones ?? actual.observaciones,
        },
        include: { paciente: true, cama: true },
      });
      if (actual.camaId) {
        await tx.cama.update({ where: { id: actual.camaId }, data: { estado: "DISPONIBLE" } });
      }
      return egresada;
    });
    registrarAuditoria(req, "EGRESO", "ADMISION", admision.id,
      `Egreso de ${nombreCompletoPaciente(admision.paciente)} (admisión #${admision.consecutivo})`);
    res.json(admision);
  } catch (e) {
    if (e instanceof Error && e.message === "NOT_FOUND") {
      res.status(404).json({ error: "Admisión no encontrada" });
    } else if (e instanceof Error && e.message === "NO_ACTIVA") {
      res.status(409).json({ error: "La admisión ya fue cerrada" });
    } else {
      res.status(500).json({ error: "Error procesando el egreso" });
    }
  }
});

// ---- Censo de camas ----
admisionesRouter.get("/camas/censo", async (_req, res) => {
  const camas = await prisma.cama.findMany({
    orderBy: [{ habitacion: "asc" }, { numero: "asc" }],
  });
  const activas = await prisma.admision.findMany({
    where: { estado: "ACTIVA", camaId: { not: null } },
    include: { paciente: true },
  });
  const porCama = new Map(activas.map((a) => [a.camaId, a]));
  res.json(
    camas.map((c) => ({
      ...c,
      admisionActual: porCama.get(c.id) ?? null,
    }))
  );
});

// Crear camas: solo admin (configuración de la infraestructura)
admisionesRouter.post("/camas", requireRole("ADMIN"), async (req, res) => {
  const schema = z.object({ habitacion: z.string().min(1), numero: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Habitación y número de cama son obligatorios" });
    return;
  }
  const cama = await prisma.cama.create({ data: parsed.data });
  res.status(201).json(cama);
});
