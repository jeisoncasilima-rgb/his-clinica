// Prueba end-to-end del Sprint 3 (escalas, notas, consentimientos, cierre HC, auditoría)
const BASE = "http://localhost:4000";

async function api(token, method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function login(email) {
  const { data } = await api(null, "POST", "/api/auth/login", { email, password: "admin123" });
  return data.token;
}

function resultado(nombre, ok, extra = "") {
  console.log(`${ok ? "✅" : "❌"} ${nombre}${extra ? " — " + extra : ""}`);
}

(async () => {
  const T_ADMIN = await login("admin@clinica.local");
  const T_MED = await login("medico@clinica.local");

  // 1. Escalas disponibles
  const { data: escalas } = await api(T_MED, "GET", "/api/escalas");
  resultado("Catálogo de escalas", escalas.length === 5, escalas.map((e) => e.codigo).join(", "));

  // 2. Camas disponibles
  const { data: camas } = await api(T_ADMIN, "GET", "/api/admisiones/camas/censo");
  const camaLibre = camas.find((c) => c.estado === "DISPONIBLE");
  resultado("Cama disponible", !!camaLibre, camaLibre?.numero);

  // 3. Admisión de hospitalización con cama
  const { data: pacientes } = await api(T_ADMIN, "GET", "/api/pacientes?q=50607080");
  const adm = await api(T_ADMIN, "POST", "/api/admisiones", {
    pacienteId: pacientes[0].id,
    tipo: "HOSPITALIZACION",
    camaId: camaLibre.id,
    motivoIngreso: "Cuadro depresivo",
  });
  resultado("Admisión hospitalización con cama", adm.status === 201, `Adm. #${adm.data.consecutivo}`);

  // 4. Plutchik: 5 SÍ = 5 puntos, riesgo moderado
  const plutchik = await api(T_MED, "POST", "/api/escalas/aplicar", {
    admisionId: adm.data.id,
    codigoEscala: "PLUTCHIK",
    respuestas: { 1: 1, 2: 1, 3: 1, 4: 0, 5: 1, 6: 1, 7: 0, 8: 0 },
  });
  resultado("Plutchik calculada en servidor", plutchik.status === 201 && plutchik.data.puntaje === 5,
    `${plutchik.data.puntaje} pts — ${plutchik.data.interpretacion}`);

  // 5. PHQ-9 completo: 2x9 = 18 (moderadamente severa)
  const phq = await api(T_MED, "POST", "/api/escalas/aplicar", {
    admisionId: adm.data.id,
    codigoEscala: "PHQ9",
    respuestas: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => [String(i), 2])),
  });
  resultado("PHQ-9 completa", phq.status === 201 && phq.data.puntaje === 18,
    `${phq.data.puntaje} pts — ${phq.data.interpretacion}`);

  // 6. PHQ-9 incompleta debe rechazarse
  const phqMal = await api(T_MED, "POST", "/api/escalas/aplicar", {
    admisionId: adm.data.id,
    codigoEscala: "PHQ9",
    respuestas: { 1: 2 },
  });
  resultado("Escala incompleta rechazada", phqMal.status === 400);

  // 7. Respuesta inválida debe rechazarse (valor fuera de rango)
  const phqInvalido = await api(T_MED, "POST", "/api/escalas/aplicar", {
    admisionId: adm.data.id,
    codigoEscala: "PHQ9",
    respuestas: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => [String(i), 9])),
  });
  resultado("Respuesta fuera de rango rechazada", phqInvalido.status === 400);

  // 8. Nota de enfermería
  const nota = await api(T_ADMIN, "POST", "/api/notas", {
    admisionId: adm.data.id,
    tipo: "ENFERMERIA",
    contenido: "07:00 - Paciente tranquila, acepta dieta. SV estables. Con acompañante en habitación.",
  });
  resultado("Nota de enfermería", nota.status === 201, nota.data.tipo);

  // 9. Consentimiento con testigo y firma
  const { data: plantillas } = await api(T_MED, "GET", "/api/consentimientos/plantillas");
  const cons = await api(T_ADMIN, "POST", "/api/consentimientos/firmar", {
    pacienteId: pacientes[0].id,
    admisionId: adm.data.id,
    plantillaId: plantillas.find((p) => p.nombre.includes("salud mental")).id,
    acepta: true,
    acompananteNombre: "María Pérez",
    acompananteParentesco: "Madre",
    testigoNombre: "Testigo demo",
    firmaBase64: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==",
  });
  resultado("Consentimiento firmado", cons.status === 201, `${cons.data.plantilla?.nombre ?? ""} con testigo y firma`);

  // 10. Cerrar HC
  const cierre = await api(T_MED, "POST", `/api/admisiones/${adm.data.id}/cerrar-hc`, {});
  resultado("Cierre de historia clínica", cierre.status === 200 && cierre.data.hcCerrada === true);

  // 11. Bloqueo post-cierre
  const notaBloqueada = await api(T_ADMIN, "POST", "/api/notas", {
    admisionId: adm.data.id, tipo: "ENFERMERIA", contenido: "Intento después del cierre",
  });
  resultado("Nota bloqueada tras cierre", notaBloqueada.status === 409);

  const escalaBloqueada = await api(T_MED, "POST", "/api/escalas/aplicar", {
    admisionId: adm.data.id, codigoEscala: "PLUTCHIK",
    respuestas: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((i) => [String(i), 0])),
  });
  resultado("Escala bloqueada tras cierre", escalaBloqueada.status === 409);

  // 12. Auditoría
  const audMed = await api(T_MED, "GET", "/api/auditoria");
  resultado("Médico NO ve auditoría", audMed.status === 403);
  const { data: logs } = await api(T_ADMIN, "GET", "/api/auditoria?limite=8");
  resultado("Admin ve auditoría", logs.length >= 5, `${logs.length} eventos recientes`);
  console.log("   Últimos eventos:");
  logs.slice(0, 5).forEach((l) => console.log(`   • [${l.accion}] ${l.entidad}: ${l.detalle}`));

  // 13. Recepción no puede escribir notas
  const T_ADM = await login("admisiones@clinica.local");
  const notaRecep = await api(T_ADM, "POST", "/api/notas", {
    admisionId: adm.data.id, tipo: "ENFERMERIA", contenido: "Recepcion intenta escribir",
  });
  resultado("Recepción no puede escribir notas clínicas", notaRecep.status === 403);

  console.log("\n🏁 Pruebas del Sprint 3 terminadas");
})();
