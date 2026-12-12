# Estado del proyecto — Comparación con ProSoft (Salud + Hiclin)

**Fecha:** 2026-10-22 · **Fuente:** análisis del código de `C:\PROSOFT` (app Electron 3.16.41)

---

## 1. Aclaración importante: no son realmente "2 apps"

Al extraer el código encontramos que `Hiclin.exe` y `Salud.exe` son **dos entradas al mismo sistema**:
comparten la misma base de datos MySQL, la misma carpeta `DATOS` y el `config.json` apunta a un solo
servidor con `MODULO: "HIC"`. El sistema completo contiene **~994 pantallas** distribuidas así:

| Módulo interno | Pantallas | Qué es |
|---|---|---|
| HICLIN (asistencial) | 197 | Historia clínica, escalas, consentimientos, evoluciones |
| SALUD (administrativo) | 578 | Facturación de servicios, entidades/EPS, inventarios, citas |
| SERVDOM | 74 | Servicios públicos (otro sector, no aplica a clínica) |
| CONTAB | 44 | Contabilidad |
| INVENT | 43 | Inventarios |
| COR | 26 | Correspondencia |
| RX | 25 | Imagenología |
| MANT | 32 | Mantenimiento/parametrización |
| ODONTO | 22 | Odontología |
| LAB | 20 | Laboratorio |
| COSTOS | 15 | Costos |
| PRY | 10 | Presupuesto |
| BAR | 8 | Bares y restaurantes (otro sector) |

**Nuestra ventaja:** nosotros construimos **una sola aplicación web modular** — los módulos se activan
por rol y por clínica. No hay que instalar nada por máquina ni dividir en dos apps. Es la evolución
natural de lo que ellos tienen y nuestro argumento comercial central.

## 2. Cobertura por módulo (lo que la clínica usa a diario)

### Módulo asistencial (equivalente a HICLIN) — **~65% cubierto**

| Función HICLIN | Nosotros | Estado |
|---|---|---|
| Apertura de historia clínica | ✅ Admisiones + atención | Completo |
| Evolución médica / control | ✅ | Completo |
| Escalas clínicas (11 en ellos) | 🟡 5 implementadas (Plutchik, PHQ-9, GAD-7, Mini-Mental, Barthel) | Suficiente para salud mental; ampliables sin programar (son datos JSON) |
| Consentimientos + firma | ✅ | Completo |
| Notas terapia/nutrición/enfermería | ✅ | Completo |
| Impresión de HC (PDF) | ✅ | Completo |
| Referencia/contrarreferencia | ✅ | Completo |
| Cierre de HC + logs | ✅ | Completo |
| Fórmulas POS/NO POS | ✅ | Completo |
| Signos vitales + gráficas | ✅ | Completo |
| **AIEPI** (0-2 meses, 2m-5a) | ❌ | Pendiente — relevante solo si atienden pediatría |
| **PYP / programas de promoción** | ❌ | Pendiente |
| **Programa de gestantes / partograma** | ❌ | No prioritario para salud mental |
| **Gestión de historias (PROG_GEST)** | ❌ | Pendiente — asignación de folios, control de HC físicas |
| **Interoperabilidad (Res. 1888)** | ❌ | Pendiente — intercambio de HC entre IPS |
| Cirugía / quirófanos | ❌ | Fase posterior |
| Imágenes asociadas al paciente | ❌ | Fase posterior |

### Módulo administrativo (equivalente a Salud) — **~35% cubierto**

| Función SALUD | Nosotros | Estado |
|---|---|---|
| Citas + agenda | 🟡 Básica: agenda diaria, cruce de horarios, estados | Falta vista semanal, lista de espera, citas web |
| Admisiones + censo de camas | ✅ | Completo para el MVP |
| Facturación + RIPS JSON | ✅ Estructura Res. 2275 | Falta validar en SISPRO |
| Factura electrónica DIAN | ❌ | Pendiente crítico (requiere proveedor tecnológico) |
| Convenios / tarifarios | 🟡 Básico (SOAT/ISS/propio + tarifas) | Falta: copagos automáticos, cuotas moderadoras, tope máx. |
| **Inventarios (~100 pantallas)** | ❌ | Pendiente grande: kardex, bodega, vencimientos |
| **Despacho de farmacia** | ❌ | Depende de inventarios |
| **Anexos / radicación de cuentas a EPS** | ❌ | Pendiente — back office de facturación |
| **Glosas (radicar/responder)** | ❌ | Pendiente |
| **Digiturno / sala de espera** | ❌ | Pendiente |
| **WhatsApp (recordatorios)** | ❌ | Pendiente |
| **Dashboards (ellos usan Power BI)** | ❌ | Pendiente — nosotros los haremos nativos |
| Usuarios/roles/auditoría | ✅ | Completo (mejor que ellos) |
| **Contabilidad (CONTAB)** | ❌ | Decisión: ¿integrar con ERP existente o construir? |
| Costos | ❌ | Fase posterior |
| Laboratorio (LAB) / RX | ❌ | Fase posterior |
| Odontología | ❌ | Fase posterior (no aplica a salud mental) |

## 3. Cómo vamos en números (estimación honesta)

- **Flujo diario completo** (paciente entra → consulta → HC → sale → se factura → se radica): el núcleo
  clínico está hecho; falta el cierre administrativo (radicación, glosas, DIAN).
- **Como producto distribuible a clínicas**: arquitectura lista (multi-rol, auditoría, API REST);
  falta multi-tenant (cada clínica sus datos) y parametrización visual.
- **Frente a las 994 pantallas de ellos**: nuestra ~1 pantalla equivale en densidad a 3-5 de las suyas
  (su sistema es de menús anidados texto), pero en módulos completos estamos aproximadamente en el
  **40% global** del alcance que ellos ofrecen — concentrado en lo que la clínica usa el 90% del tiempo.

## 4. Hoja de ruta para alcanzarlos (y superarlos)

### Sprint 5 — Completar el ciclo administrativo (crítico para producción)
1. Catálogos completos CIE-10 + CUPS (carga masiva de archivos del Ministerio)
2. Copagos/cuotas moderadas automáticas por régimen
3. Radicación de cuentas a EPS + control de glosas
4. Dashboards nativos (ocupación, facturación por convenio, productividad por médico)

### Sprint 6 — Experiencia y comunicación
5. WhatsApp: recordatorios de citas y confirmación (base: API WhatsApp Business)
6. Lista de espera + vista semanal de agenda
7. Gestión de historias (folios, control de HC física)

### Sprint 7 — Farmacia e inventarios (el bloque más grande de Salud)
8. Inventario: entradas/salidas, kardex, vencimientos, mínimos
9. Despacho de farmacia vinculado a fórmulas médicas

### Sprint 8 — Producción
10. Multi-tenant (cada clínica aislada), DIAN, validación SISPRO, migración de datos, UAT

### Después (a demanda del cliente)
- LAB/RX, cirugía, AIEPI/PYP (si atienden pediatría), odontología (para vender a otras clínicas)
