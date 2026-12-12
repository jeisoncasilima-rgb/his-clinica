import { app } from "./app";
import { config } from "./lib/config";
import { prisma } from "./lib/prisma";

async function main() {
  try {
    await prisma.$connect();
    console.log("✅ Conectado a PostgreSQL");
  } catch (e) {
    console.error("❌ No se pudo conectar a la base de datos:", e);
    process.exit(1);
  }

  app.listen(config.port, () => {
    console.log(`🏥 HIS Clínica API escuchando en http://localhost:${config.port}`);
    console.log(`   Health check: http://localhost:${config.port}/api/health`);
  });
}

main();

process.on("SIGINT", async () => {
  await prisma.$disconnect();
  process.exit(0);
});
