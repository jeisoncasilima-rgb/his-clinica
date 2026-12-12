import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { signToken, authenticate } from "../middleware/auth";

export const authRouter = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

authRouter.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Email y contraseña son obligatorios" });
    return;
  }

  const usuario = await prisma.usuario.findUnique({
    where: { email: parsed.data.email.toLowerCase() },
  });

  if (!usuario || !usuario.activo) {
    res.status(401).json({ error: "Credenciales incorrectas" });
    return;
  }

  const valido = await bcrypt.compare(parsed.data.password, usuario.passwordHash);
  if (!valido) {
    res.status(401).json({ error: "Credenciales incorrectas" });
    return;
  }

  const token = signToken({
    usuarioId: usuario.id,
    email: usuario.email,
    rol: usuario.rol,
    nombreCompleto: usuario.nombreCompleto,
    profesionalId: usuario.profesionalId,
  });

  res.json({
    token,
    usuario: {
      id: usuario.id,
      email: usuario.email,
      nombreCompleto: usuario.nombreCompleto,
      rol: usuario.rol,
      profesionalId: usuario.profesionalId,
    },
  });
});

authRouter.get("/me", authenticate, (req, res) => {
  res.json({ usuario: req.usuario });
});
