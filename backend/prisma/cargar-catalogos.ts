// ============================================================================
// Carga masiva de catálogos oficiales CIE-10 y CUPS desde archivos CSV
//
// Fuentes usadas (públicas):
//   - CIE-10:  https://raw.githubusercontent.com/verasativa/CIE-10/master/cie-10.csv
//   - CUPS:    https://raw.githubusercontent.com/proyais/openDataSalud/master/cups/cups2077.csv
//
// USO:  npx tsx prisma/cargar-catalogos.ts
// ============================================================================
import { PrismaClient } from "@prisma/client";
import { readFileSync, existsSync } from "fs";
import { parse } from "path";

const prisma = new PrismaClient();

/** Parser CSV simple que soporta comillas y comas dentro de campos */
function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let enComillas = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (enComillas && line[i + 1] === '"') { cur += '"'; i++; }
      else enComillas = !enComillas;
    } else if (c === "," && !enComillas) {
      out.push(cur); cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

async function cargarCie10(ruta: string) {
  if (!existsSync(ruta)) {
    console.log(`  ⚠️  No se encontró ${ruta}; se omite CIE-10`);
    return;
  }
  const lineas = readFileSync(ruta, "utf-8").split(/\r?\n/).filter((l) => l.trim());
  const registros: { codigo: string; descripcion: string }[] = [];

  for (const linea of lineas.slice(1)) { // saltar encabezado
    const col = parseCsvLine(linea);
    // code, ..., description, level, source — solo códigos reales (nivel >= 2)
    const codigo = col[0];
    const descripcion = col[6];
    const nivel = parseInt(col[7], 10);
    if (!codigo || !descripcion || isNaN(nivel) || nivel < 2) continue;
    // Códigos reales: 3 caracteres (A00) o 4 (A000, formato RIPS colombiano)
    if (!/^[A-Z]\d{2}\d?$/.test(codigo)) continue;
    registros.push({ codigo, descripcion });
  }

  console.log(`  CIE-10: ${registros.length} códigos válidos encontrados`);
  await prisma.cie10.deleteMany({});
  for (let i = 0; i < registros.length; i += 1000) {
    await prisma.cie10.createMany({ data: registros.slice(i, i + 1000), skipDuplicates: true });
  }
  console.log(`  ✓ CIE-10 cargado en la base de datos`);
}

async function cargarCups(ruta: string) {
  if (!existsSync(ruta)) {
    console.log(`  ⚠️  No se encontró ${ruta}; se omite CUPS`);
    return;
  }
  const lineas = readFileSync(ruta, "utf-8").split(/\r?\n/).filter((l) => l.trim());
  const registros: { codigo: string; descripcion: string; categoria: string }[] = [];
  let categorias = new Map<string, string>(); // codigo_cups -> sección

  for (const linea of lineas.slice(1)) {
    const col = parseCsvLine(linea);
    const codigo = col[8];
    const descripcion = col[9];
    const seccion = col[0];
    if (!codigo || !/^\d{4,6}$/.test(codigo)) continue; // descarta filas de grupos sin código
    if (!descripcion || descripcion.length < 4) continue;
    categorias.set(codigo, seccion || "");
    registros.push({ codigo, descripcion, categoria: "" });
  }

  // Recalcular categoría por sección
  const datos = registros.map((r) => ({ ...r, categoria: clasificarSeccion(categorias.get(r.codigo) ?? "") }));

  console.log(`  CUPS: ${datos.length} códigos válidos encontrados`);
  await prisma.cups.deleteMany({});
  for (let i = 0; i < datos.length; i += 1000) {
    await prisma.cups.createMany({ data: datos.slice(i, i + 1000), skipDuplicates: true });
  }
  console.log(`  ✓ CUPS cargado en la base de datos`);
}

function clasificarSeccion(seccion: string): string {
  const s = seccion.toUpperCase();
  if (s.includes("QUIRURGIC")) return "PROCEDIMIENTO";
  if (s.includes("CONSULTA")) return "CONSULTA";
  if (s.includes("LABORATORIO") || s.includes("PATRON")) return "LABORATORIO";
  if (s.includes("IMAGEN") || s.includes("DIAGN")) return "IMAGENOLOGIA";
  return "OTRO";
}

async function main() {
  console.log("📦 Cargando catálogos oficiales...\n");
  await cargarCie10("cie10_full.csv");
  await cargarCups("cups_full.csv");

  const [nCie, nCups] = await Promise.all([prisma.cie10.count(), prisma.cups.count()]);
  console.log(`\n✅ Totales en base de datos: CIE-10 = ${nCie} · CUPS = ${nCups}`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
