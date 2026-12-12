import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { authenticate, requireRole } from "../middleware/auth";
import { registrarAuditoria } from "../lib/auditoria";

export const catalogosRouter = Router();
catalogosRouter.use(authenticate);

// ---- CIE-10 ----
// GET /api/catalogos/cie10?q=dengue
catalogosRouter.get("/cie10", async (req, res) => {
  const q = (req.query.q as string)?.trim() || "";
  const resultados = await prisma.cie10.findMany({
    where: q
      ? {
          OR: [
            { codigo: { startsWith: q.toUpperCase() } },
            { descripcion: { contains: q, mode: "insensitive" } },
          ],
        }
      : {},
    take: 20,
    orderBy: { codigo: "asc" },
  });
  res.json(resultados);
});

// ---- CUPS ----
catalogosRouter.get("/cups", async (req, res) => {
  const q = (req.query.q as string)?.trim() || "";
  const resultados = await prisma.cups.findMany({
    where: q
      ? {
          OR: [
            { codigo: { startsWith: q } },
            { descripcion: { contains: q, mode: "insensitive" } },
          ],
        }
      : {},
    take: 20,
    orderBy: { codigo: "asc" },
  });
  res.json(resultados);
});

// ---- Importación masiva de catálogos (actualizaciones oficiales del Ministerio) ----
// Acepta CSV con líneas "codigo,descripcion" — igual que la carpeta IMPORTAR de ProSoft
const importarSchema = z.object({
  tipo: z.enum(["CIE10", "CUPS"]),
  csv: z.string().min(10).max(5_000_000), // máximo ~5MB
});

catalogosRouter.post("/importar", requireRole("ADMIN"), async (req, res) => {
  const parsed = importarSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos inválidos: debe enviar { tipo: CIE10|CUPS, csv }" });
    return;
  }

  function parsearLinea(linea: string): string[] {
    const out: string[] = [];
    let cur = "";
    let enComillas = false;
    for (let i = 0; i < linea.length; i++) {
      const c = linea[i];
      if (c === '"') enComillas = !enComillas;
      else if (c === "," && !enComillas) { out.push(cur); cur = ""; }
      else cur += c;
    }
    out.push(cur);
    return out.map((s) => s.trim());
  }

  const lineas = parsed.data.csv.split(/\r?\n/).filter((l) => l.trim());
  const registros: { codigo: string; descripcion: string }[] = [];
  for (const linea of lineas) {
    const col = parsearLinea(linea);
    let codigo = col[0];
    let descripcion = col[1];
    // Formato CIE-10 de verasativa: code,...,description,level,source
    if (parsed.data.tipo === "CIE10" && col.length >= 9 && /^\d+$/.test(col[col.length - 2])) {
      codigo = col[0];
      descripcion = col.slice(6, col.length - 2).join(",");
    }
    codigo = codigo.replace(/["\r]/g, "").toUpperCase();
    descripcion = descripcion?.replace(/"/g, "");
    if (!codigo || !descripcion || descripcion.length < 3) continue;
    if (parsed.data.tipo === "CIE10" && !/^[A-Z]\d{2}\d?$/.test(codigo)) continue;
    if (parsed.data.tipo === "CUPS" && !/^\d{4,6}$/.test(codigo)) continue;
    registros.push({ codigo, descripcion });
  }

  if (registros.length === 0) {
    res.status(400).json({ error: "No se encontraron registros válidos en el CSV" });
    return;
  }

  for (let i = 0; i < registros.length; i += 1000) {
    const lote = registros.slice(i, i + 1000);
    if (parsed.data.tipo === "CIE10") {
      await prisma.$transaction(
        lote.map((r) => prisma.cie10.upsert({ where: { codigo: r.codigo }, update: { descripcion: r.descripcion }, create: r }))
      );
    } else {
      await prisma.$transaction(
        lote.map((r) => prisma.cups.upsert({ where: { codigo: r.codigo }, update: { descripcion: r.descripcion }, create: r }))
      );
    }
  }

  registrarAuditoria(req, "CREAR", "CATALOGO", parsed.data.tipo,
    `Importación masiva de ${registros.length} registros ${parsed.data.tipo}`);

  res.json({ mensaje: `${registros.length} registros de ${parsed.data.tipo} importados/actualizados` });
});

// ---- Convenios y tarifas ----
catalogosRouter.get("/convenios", async (_req, res) => {
  const convenios = await prisma.convenio.findMany({
    where: { activo: true },
    include: { tarifas: { where: { activo: true } } },
  });
  res.json(convenios);
});

const convenioSchema = z.object({
  nombre: z.string().min(1),
  entidad: z.string().min(1),
  manual: z.enum(["SOAT", "ISS_2001", "PROPIO"]).default("PROPIO"),
  porcentaje: z.number().min(0).default(100),
});

catalogosRouter.post("/convenios", requireRole("ADMIN"), async (req, res) => {
  const parsed = convenioSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos inválidos", detalles: parsed.error.flatten() });
    return;
  }
  const convenio = await prisma.convenio.create({ data: parsed.data });
  res.status(201).json(convenio);
});

// DELETE /api/catalogos/convenios/:id — eliminar convenio (solo admin, sin facturas asociadas)
catalogosRouter.delete("/convenios/:id", requireRole("ADMIN"), async (req, res) => {
  const enUso = await prisma.factura.findFirst({ where: { convenioId: req.params.id } });
  if (enUso) {
    res.status(409).json({ error: "Este convenio tiene facturas asociadas y no se puede eliminar" });
    return;
  }
  await prisma.tarifa.deleteMany({ where: { convenioId: req.params.id } });
  await prisma.convenio.delete({ where: { id: req.params.id } });
  registrarAuditoria(req, "ELIMINAR", "CONVENIO", req.params.id, "Convenio eliminado junto con sus tarifas");
  res.json({ mensaje: "Convenio eliminado" });
});

const tarifaSchema = z.object({
  convenioId: z.string().min(1),
  codigoCups: z.string().min(1),
  descripcion: z.string().min(1),
  precioBase: z.number().min(0),
});

catalogosRouter.post("/tarifas", requireRole("ADMIN"), async (req, res) => {
  const parsed = tarifaSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos inválidos", detalles: parsed.error.flatten() });
    return;
  }
  const tarifa = await prisma.tarifa.create({ data: parsed.data });
  res.status(201).json(tarifa);
});
