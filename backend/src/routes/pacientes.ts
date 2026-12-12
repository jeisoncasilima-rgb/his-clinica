import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { authenticate, requireRole } from "../middleware/auth";
import { registrarAuditoria } from "../lib/auditoria";
import { nombreCompletoPaciente } from "../utils/helpers";

export const pacientesRouter = Router();
pacientesRouter.use(authenticate);

const pacienteSchema = z.object({
  tipoDocumento: z.enum(["CC", "TI", "CE", "RC", "PA", "MS", "AS", "PT"]),
  numeroDocumento: z.string().min(3),
  primerNombre: z.string().min(1),
  segundoNombre: z.string().optional(),
  primerApellido: z.string().min(1),
  segundoApellido: z.string().optional(),
  fechaNacimiento: z.string(), // ISO date
  sexo: z.enum(["MASCULINO", "FEMENINO", "OTRO"]),
  telefono: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  direccion: z.string().optional(),
  ciudad: z.string().optional(),
  regimen: z.enum(["CONTRIBUTIVO", "SUBSIDIADO", "ESPECIAL", "PARTICULAR"]).default("PARTICULAR"),
  eps: z.string().optional(),
  grupoSanguineo: z.string().optional(),
  alergias: z.string().optional(),
  telefono2: z.string().optional(),
  ocupacion: z.string().optional(),
  etnia: z.string().optional(),
  acudienteNombre: z.string().optional(),
  acudienteTelefono: z.string().optional(),
  acudienteParentesco: z.string().optional(),
});

// GET /api/pacientes?q=texto — búsqueda por documento, nombre o apellido
pacientesRouter.get("/", async (req, res) => {
  const q = (req.query.q as string)?.trim() || "";
  const pacientes = await prisma.paciente.findMany({
    where: q
      ? {
          activo: true,
          OR: [
            { numeroDocumento: { contains: q, mode: "insensitive" } },
            { primerNombre: { contains: q, mode: "insensitive" } },
            { primerApellido: { contains: q, mode: "insensitive" } },
          ],
        }
      : { activo: true },
    orderBy: [{ primerApellido: "asc" }],
    take: 50,
  });
  res.json(pacientes);
});

pacientesRouter.get("/:id", async (req, res) => {
  const paciente = await prisma.paciente.findUnique({
    where: { id: req.params.id },
    include: {
      admisiones: { orderBy: { fechaIngreso: "desc" }, take: 20 },
      citas: { orderBy: { fechaHora: "desc" }, take: 20, include: { profesional: true } },
    },
  });
  if (!paciente) {
    res.status(404).json({ error: "Paciente no encontrado" });
    return;
  }
  res.json(paciente);
});

// Crear paciente: recepción (ADMISIONISTA) y admin
pacientesRouter.post("/", requireRole("ADMIN", "ADMISIONISTA"), async (req, res) => {
  const parsed = pacienteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos inválidos", detalles: parsed.error.flatten() });
    return;
  }
  const existe = await prisma.paciente.findUnique({
    where: { numeroDocumento: parsed.data.numeroDocumento },
  });
  if (existe) {
    res.status(409).json({ error: "Ya existe un paciente con ese número de documento" });
    return;
  }
  const paciente = await prisma.paciente.create({
    data: {
      ...parsed.data,
      email: parsed.data.email || null,
      fechaNacimiento: new Date(parsed.data.fechaNacimiento),
    },
  });

  registrarAuditoria(req, "CREAR", "PACIENTE", paciente.id,
    `Registro de ${nombreCompletoPaciente(paciente)} (${paciente.tipoDocumento} ${paciente.numeroDocumento})`);

  res.status(201).json(paciente);
});

// Editar paciente: solo admin (recepción solo crea)
pacientesRouter.put("/:id", requireRole("ADMIN"), async (req, res) => {
  const parsed = pacienteSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos inválidos", detalles: parsed.error.flatten() });
    return;
  }
  try {
    const paciente = await prisma.paciente.update({
      where: { id: req.params.id },
      data: {
        ...parsed.data,
        ...(parsed.data.fechaNacimiento && { fechaNacimiento: new Date(parsed.data.fechaNacimiento) }),
      },
    });
    registrarAuditoria(req, "MODIFICAR", "PACIENTE", paciente.id,
      `Actualización de datos de ${nombreCompletoPaciente(paciente)}`);
    res.json(paciente);
  } catch {
    res.status(404).json({ error: "Paciente no encontrado" });
  }
});

// Eliminar paciente (borrado lógico): solo admin
pacientesRouter.delete("/:id", requireRole("ADMIN"), async (req, res) => {
  try {
    // No borrar físicamente: preserva la trazabilidad de la historia clínica
    const paciente = await prisma.paciente.update({
      where: { id: req.params.id },
      data: { activo: false },
    });
    registrarAuditoria(req, "DESACTIVAR", "PACIENTE", paciente.id,
      `Desactivación de ${nombreCompletoPaciente(paciente)}`);
    res.json({ mensaje: "Paciente desactivado", paciente });
  } catch {
    res.status(404).json({ error: "Paciente no encontrado" });
  }
});

// Reactivar paciente: solo admin
pacientesRouter.post("/:id/reactivar", requireRole("ADMIN"), async (req, res) => {
  try {
    const paciente = await prisma.paciente.update({
      where: { id: req.params.id },
      data: { activo: true },
    });
    registrarAuditoria(req, "REACTIVAR", "PACIENTE", paciente.id,
      `Reactivación de ${nombreCompletoPaciente(paciente)}`);
    res.json({ mensaje: "Paciente reactivado", paciente });
  } catch {
    res.status(404).json({ error: "Paciente no encontrado" });
  }
});
