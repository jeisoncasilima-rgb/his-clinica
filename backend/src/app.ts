import express from "express";
import "express-async-errors"; // Propaga errores de rutas async al manejador de errores
import cors from "cors";
import { config } from "./lib/config";
import { authRouter } from "./routes/auth";
import { pacientesRouter } from "./routes/pacientes";
import { profesionalesRouter } from "./routes/profesionales";
import { citasRouter } from "./routes/citas";
import { admisionesRouter } from "./routes/admisiones";
import { atencionesRouter } from "./routes/atenciones";
import { catalogosRouter } from "./routes/catalogos";
import { usuariosRouter } from "./routes/usuarios";
import { escalasRouter } from "./routes/escalas";
import { notasRouter } from "./routes/notas";
import { consentimientosRouter } from "./routes/consentimientos";
import { auditoriaRouter } from "./routes/auditoria";
import { referenciasRouter } from "./routes/referencias";
import { copagosRouter } from "./routes/copagos";
import { carteraRouter } from "./routes/cartera";
import { indicadoresRouter } from "./routes/indicadores";
import { turnosRouter } from "./routes/turnos";
import { facturacionRouter } from "./routes/facturacion";

export const app = express();

app.use(cors({ origin: config.frontendUrl, credentials: true }));
app.use(express.json({ limit: "2mb" }));

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", servicio: "HIS Clínica", version: "0.1.0" });
});

app.use("/api/auth", authRouter);
app.use("/api/pacientes", pacientesRouter);
app.use("/api/profesionales", profesionalesRouter);
app.use("/api/citas", citasRouter);
app.use("/api/admisiones", admisionesRouter);
app.use("/api/atenciones", atencionesRouter);
app.use("/api/catalogos", catalogosRouter);
app.use("/api/usuarios", usuariosRouter);
app.use("/api/escalas", escalasRouter);
app.use("/api/notas", notasRouter);
app.use("/api/consentimientos", consentimientosRouter);
app.use("/api/auditoria", auditoriaRouter);
app.use("/api/referencias", referenciasRouter);
app.use("/api/copagos", copagosRouter);
app.use("/api/cartera", carteraRouter);
app.use("/api/indicadores", indicadoresRouter);
app.use("/api/turnos", turnosRouter);
app.use("/api/facturacion", facturacionRouter);

// Manejador de errores global
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("❌ Error no controlado:", err);
  res.status(500).json({ error: "Error interno del servidor" });
});

// 404
app.use((_req, res) => {
  res.status(404).json({ error: "Ruta no encontrada" });
});
