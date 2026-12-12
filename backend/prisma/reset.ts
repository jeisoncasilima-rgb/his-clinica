// ============================================================================
// REINICIO DE DATOS — deja el sistema en blanco para pruebas desde cero
//
// CONSERVA (configuración):
//   - Usuario admin@clinica.local (único usuario)
//   - Camas (reestablecidas a DISPONIBLE)
//   - Convenios y tarifas
//   - Catálogos: CIE-10, CUPS, escalas clínicas, plantillas de consentimientos
//
// BORRA (datos de operación):
//   - Demás usuarios, profesionales, pacientes, citas, admisiones, atenciones,
//     notas, escalas aplicadas, consentimientos firmados, facturas, RIPS,
//     referencias y logs de auditoría
//
// USO:  npx tsx prisma/reset.ts
// ============================================================================
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const EMAIL_ADMIN_QUE_CONSERVA = "admin@clinica.local";

async function main() {
  console.log("🧹 Reiniciando la base de datos...\n");

  // Orden: primero lo dependiente, después lo base
  const pasos: [string, () => Promise<unknown>][] = [
    ["Logs de auditoría", () => prisma.auditoriaLog.deleteMany({})],
    ["Documentos RIPS", () => prisma.ripsDocumento.deleteMany({})],
    ["Facturas (y sus ítems en cascada)", () => prisma.factura.deleteMany({})],
    ["Referencias / contrarreferencias", () => prisma.referencia.deleteMany({})],
    ["Escalas aplicadas", () => prisma.escalaAplicada.deleteMany({})],
    ["Fórmulas médicas", () => prisma.formula.deleteMany({})],
    ["Atenciones (evoluciones)", () => prisma.atencion.deleteMany({})],
    ["Notas de profesionales", () => prisma.notaProfesional.deleteMany({})],
    ["Consentimientos firmados", () => prisma.consentimientoFirmado.deleteMany({})],
    ["Citas", () => prisma.cita.deleteMany({})],
    ["Admisiones", () => prisma.admision.deleteMany({})],
    ["Pacientes", () => prisma.paciente.deleteMany({})],
    ["Usuarios (excepto admin)", () =>
      prisma.usuario.deleteMany({ where: { email: { not: EMAIL_ADMIN_QUE_CONSERVA } } })],
    ["Profesionales", () => prisma.profesional.deleteMany({})],
  ];

  for (const [nombre, fn] of pasos) {
    const r = await fn();
    console.log(`  ✓ ${nombre}: ${r.count ?? 0} eliminado(s)`);
  }

  // Camas: conservar la infraestructura pero liberarlas
  const camas = await prisma.cama.updateMany({ data: { estado: "DISPONIBLE" } });
  console.log(`  ✓ Camas liberadas: ${camas.count} en estado DISPONIBLE`);

  // Resumen de lo que queda
  const [usuarios, pacientes, citas, admisiones, facturas, camasTotales] = await Promise.all([
    prisma.usuario.findMany({ select: { email: true, rol: true } }),
    prisma.paciente.count(),
    prisma.cita.count(),
    prisma.admision.count(),
    prisma.factura.count(),
    prisma.cama.count(),
  ]);

  console.log("\n📊 Estado final:");
  console.log(`  Usuarios restantes: ${usuarios.map((u) => `${u.email} (${u.rol})`).join(", ")}`);
  console.log(`  Pacientes: ${pacientes} · Citas: ${citas} · Admisiones: ${admisiones} · Facturas: ${facturas}`);
  console.log(`  Camas disponibles: ${camasTotales}`);
  console.log("\n✅ Sistema en blanco. Ya puedes empezar tus pruebas desde cero.");
  console.log("   Sugerencia: entra como admin, crea a recepción y a los médicos con");
  console.log("   su profesional, y luego prueba el flujo completo de atención.");
}

main()
  .catch((e) => {
    console.error("❌ Error durante el reinicio:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
