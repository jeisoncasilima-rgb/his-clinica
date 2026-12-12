// ============================================================================
// Gestión de usuarios del sistema — SOLO ADMIN
// ============================================================================
import { Router } from "express";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma";
import { authenticate, requireRole } from "../middleware/auth";

export const usuariosRouter = Router();
usuariosRouter.use(authenticate, requireRole("ADMIN"));

const usuarioSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, "La contraseña debe tener mínimo 8 caracteres"),
  nombreCompleto: z.string().min(1),
  rol: z.enum(["ADMIN", "MEDICO", "ENFERMERO", "ADMISIONISTA", "FACTURADOR"]),
  profesionalId: z.string().optional().nullable(),
  // Datos para crear el profesional en el mismo paso (cuando el rol es MEDICO
  // y no existe aún un profesional para vincular)
  profesionalNuevo: z
    .object({
      numeroDocumento: z.string().min(3),
      registroMedico: z.string().optional(),
      especialidad: z.string().optional(),
    })
    .optional(),
});

// GET /api/usuarios — lista todos los usuarios (sin hashes)
usuariosRouter.get("/", async (_req, res) => {
  const usuarios = await prisma.usuario.findMany({
    select: {
      id: true,
      email: true,
      nombreCompleto: true,
      rol: true,
      activo: true,
      profesionalId: true,
      profesional: { select: { nombres: true, apellidos: true, especialidad: true } },
      createdAt: true,
    },
    orderBy: { nombreCompleto: "asc" },
  });
  res.json(usuarios);
});

// POST /api/usuarios — crear usuario con rol
usuariosRouter.post("/", async (req, res) => {
  const parsed = usuarioSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos inválidos", detalles: parsed.error.flatten() });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  const existe = await prisma.usuario.findUnique({ where: { email } });
  if (existe) {
    res.status(409).json({ error: "Ya existe un usuario con ese email" });
    return;
  }
  // Si es MEDICO con datos de profesional nuevo, se crea y vincula en una transacción
  if (parsed.data.rol === "MEDICO" && parsed.data.profesionalNuevo && !parsed.data.profesionalId) {
    const existeProf = await prisma.profesional.findUnique({
      where: { numeroDocumento: parsed.data.profesionalNuevo.numeroDocumento },
    });
    if (existeProf) {
      res.status(409).json({
        error: `Ya existe un profesional con el documento ${parsed.data.profesionalNuevo.numeroDocumento}. Vincúlalo desde la lista de usuarios.`,
      });
      return;
    }
  }

  const usuario = await prisma.$transaction(async (tx) => {
    let profesionalId = parsed.data.profesionalId || null;

    if (parsed.data.rol === "MEDICO" && parsed.data.profesionalNuevo && !profesionalId) {
      // Dividir "Nombres Apellidos" en dos campos
      const partes = parsed.data.nombreCompleto.trim().split(/\s+/);
      const nombres = partes.slice(0, Math.ceil(partes.length / 2)).join(" ");
      const apellidos = partes.slice(Math.ceil(partes.length / 2)).join(" ");
      const nuevo = await tx.profesional.create({
        data: {
          numeroDocumento: parsed.data.profesionalNuevo.numeroDocumento,
          nombres,
          apellidos,
          registroMedico: parsed.data.profesionalNuevo.registroMedico,
          especialidad: parsed.data.profesionalNuevo.especialidad,
        },
      });
      profesionalId = nuevo.id;
    }

    return tx.usuario.create({
      data: {
        email,
        passwordHash: await bcrypt.hash(parsed.data.password, 10),
        nombreCompleto: parsed.data.nombreCompleto,
        rol: parsed.data.rol,
        profesionalId,
      },
      select: { id: true, email: true, nombreCompleto: true, rol: true, activo: true, profesionalId: true },
    });
  });

  res.status(201).json({ mensaje: "Usuario creado", usuario });
});

const actualizarSchema = z.object({
  nombreCompleto: z.string().min(1).optional(),
  rol: z.enum(["ADMIN", "MEDICO", "ENFERMERO", "ADMISIONISTA", "FACTURADOR"]).optional(),
  profesionalId: z.string().optional().nullable(),
  password: z.string().min(8).optional(), // reset de contraseña
});

// PATCH /api/usuarios/:id — actualizar rol, nombre, profesional o contraseña
usuariosRouter.patch("/:id", async (req, res) => {
  const parsed = actualizarSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos inválidos", detalles: parsed.error.flatten() });
    return;
  }
  const { password, profesionalId, ...resto } = parsed.data;
  try {
    const usuario = await prisma.usuario.update({
      where: { id: req.params.id },
      data: {
        ...resto,
        ...(profesionalId !== undefined && { profesionalId }),
        ...(password && { passwordHash: await bcrypt.hash(password, 10) }),
      },
      select: { id: true, email: true, nombreCompleto: true, rol: true, activo: true },
    });
    res.json(usuario);
  } catch {
    res.status(404).json({ error: "Usuario no encontrado" });
  }
});

// PATCH /api/usuarios/:id/activo — activar o desactivar
usuariosRouter.patch("/:id/activo", async (req, res) => {
  const schema = z.object({ activo: z.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Debe indicar { activo: boolean }" });
    return;
  }
  // No permitir que el admin se desactive a sí mismo
  if (req.params.id === req.usuario!.usuarioId && !parsed.data.activo) {
    res.status(400).json({ error: "No puedes desactivar tu propio usuario" });
    return;
  }
  try {
    const usuario = await prisma.usuario.update({
      where: { id: req.params.id },
      data: { activo: parsed.data.activo },
      select: { id: true, email: true, nombreCompleto: true, rol: true, activo: true },
    });
    res.json(usuario);
  } catch {
    res.status(404).json({ error: "Usuario no encontrado" });
  }
});
