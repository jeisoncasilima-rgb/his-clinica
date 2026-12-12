import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { authenticate, requireRole } from "../middleware/auth";
import { registrarAuditoria } from "../lib/auditoria";

export const atencionesRouter = Router();
atencionesRouter.use(authenticate);

const formulaSchema = z.object({
  medicamento: z.string().min(1),
  codigoAtc: z.string().optional(),
  esPos: z.boolean().default(true),
  dosis: z.string().min(1),
  frecuencia: z.string().min(1),
  duracionDias: z.number().int().min(1),
  cantidad: z.number().int().min(1).default(1),
  observaciones: z.string().optional(),
});

// Historia clínica / nota de evolución
const atencionSchema = z.object({
  admisionId: z.string().min(1),
  motivoConsulta: z.string().min(1),
  enfermedadActual: z.string().min(1),
  antecedentes: z.string().optional(),

  tensionSistolica: z.number().int().min(40).max(300).optional(),
  tensionDiastolica: z.number().int().min(20).max(200).optional(),
  frecuenciaCardiaca: z.number().int().min(20).max(250).optional(),
  frecuenciaRespiratoria: z.number().int().min(5).max(80).optional(),
  temperatura: z.number().min(30).max(45).optional(),
  saturacionO2: z.number().int().min(50).max(100).optional(),
  peso: z.number().min(0.5).max(500).optional(),
  talla: z.number().min(20).max(300).optional(),
  revisionPorSistemas: z.string().optional(),
  examenFisico: z.string().optional(),

  diagnosticoPrincipal: z.string().min(3), // CIE-10
  diagnosticoRel1: z.string().optional(),
  diagnosticoRel2: z.string().optional(),
  causaExterna: z.string().default("13"),
  finalidadConsulta: z.string().default("10"),
  tipoDiagnostico: z.string().default("2"),

  planManejo: z.string().optional(),
  incapacidadDias: z.number().int().min(0).max(540).optional(),
  recomendaciones: z.string().optional(),

  formulas: z.array(formulaSchema).default([]),
});

// GET /api/atenciones/signos-vitales?admisionId=xxx — serie temporal para gráficas
// (debe declararse antes de GET /:id)
atencionesRouter.get("/signos-vitales", async (req, res) => {
  const { admisionId } = req.query;
  if (!admisionId) {
    res.status(400).json({ error: "admisionId es requerido" });
    return;
  }
  const atenciones = await prisma.atencion.findMany({
    where: { admisionId: admisionId as string, NOT: { AND: [{ tensionSistolica: null }, { tensionDiastolica: null }, { frecuenciaCardiaca: null }, { temperatura: null }] } },
    select: {
      fecha: true,
      tensionSistolica: true,
      tensionDiastolica: true,
      frecuenciaCardiaca: true,
      frecuenciaRespiratoria: true,
      temperatura: true,
      saturacionO2: true,
      peso: true,
    },
    orderBy: { fecha: "asc" },
  });
  res.json(atenciones);
});

// GET /api/atenciones?pacienteId=xxx — historia clínica completa del paciente
atencionesRouter.get("/", async (req, res) => {
  const { pacienteId } = req.query;
  if (!pacienteId) {
    res.status(400).json({ error: "pacienteId es requerido" });
    return;
  }
  const atenciones = await prisma.atencion.findMany({
    where: { admision: { pacienteId: pacienteId as string } },
    include: {
      profesional: true,
      formulas: true,
      admision: { select: { consecutivo: true, tipo: true, fechaIngreso: true } },
    },
    orderBy: { fecha: "desc" },
  });
  res.json(atenciones);
});

// POST /api/atenciones — registrar atención (solo médicos)
atencionesRouter.post("/", requireRole("MEDICO", "ADMIN"), async (req, res) => {
  const parsed = atencionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos inválidos", detalles: parsed.error.flatten() });
    return;
  }

  // Verificar que la admisión exista y esté activa
  const admision = await prisma.admision.findUnique({ where: { id: parsed.data.admisionId } });
  if (!admision) {
    res.status(404).json({ error: "Admisión no encontrada" });
    return;
  }
  if (admision.estado !== "ACTIVA") {
    res.status(409).json({ error: "La admisión está cerrada, no se pueden agregar notas" });
    return;
  }
  if (admision.hcCerrada) {
    res.status(409).json({ error: "La historia clínica está cerrada y no admite nuevos registros. Debe hacerse por adenda." });
    return;
  }

  // El médico autenticado debe tener perfil de profesional
  const profesionalId = req.usuario!.profesionalId;
  if (!profesionalId) {
    res.status(400).json({ error: "Tu usuario no está vinculado a un profesional de la salud" });
    return;
  }

  const { formulas, ...datosAtencion } = parsed.data;

  const atencion = await prisma.atencion.create({
    data: {
      ...datosAtencion,
      profesionalId,
      formulas: { create: formulas },
    },
    include: { profesional: true, formulas: true },
  });

  registrarAuditoria(req, "CREAR", "ATENCION", atencion.id,
    `Evolución médica — Dx ${parsed.data.diagnosticoPrincipal} (profesional ${req.usuario!.nombreCompleto})`);

  res.status(201).json(atencion);
});

atencionesRouter.get("/:id", async (req, res) => {
  const atencion = await prisma.atencion.findUnique({
    where: { id: req.params.id },
    include: {
      profesional: true,
      formulas: true,
      admision: { include: { paciente: true } },
    },
  });
  if (!atencion) {
    res.status(404).json({ error: "Atención no encontrada" });
    return;
  }
  res.json(atencion);
});
