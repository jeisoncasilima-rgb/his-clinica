// ============================================================================
// Semilla: parámetros de copagos/cuotas moderadoras por vigencia
// ⚠️ IMPORTANTE: los valores son de referencia y DEBEN confirmarse/ajustarse
//    por el administrador con la resolución del Ministerio vigente para 2026.
// ============================================================================
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const vigencia = new Date().getFullYear();

  await prisma.parametrosCopago.upsert({
    where: { vigencia },
    update: {},
    create: {
      vigencia,
      smmlv: 1_623_500, // ⚠️ EDITABLE: confirmar SMMLV vigente
      rangosJson: {
        // Cuotas fijas para régimen subsidiado (por tipo de servicio) — EDITABLES
        subsidiado: {
          CONSULTA: 5_000,
          PROCEDIMIENTO: 10_000,
          HOSPITALIZACION: 20_000,
          LABORATORIO: 5_000,
          IMAGENOLOGIA: 8_000,
          OTRO: 5_000,
        },
        // Régimen contributivo: porcentaje del valor del servicio con tope en SMMLV
        contributivo: { porcentaje: 15, topeSmmlv: 1 },
      },
      nota: "Parámetros de referencia. Confirmar con la resolución del Ministerio vigente y ajustar desde el seed o actualizando la tabla ParametrosCopago.",
    },
  });

  console.log(`✅ Parámetros de copago ${vigencia} sembrados (smmlv: 1.623.500 — EDITABLE)`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
