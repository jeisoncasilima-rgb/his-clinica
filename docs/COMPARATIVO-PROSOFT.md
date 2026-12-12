# Análisis competitivo — ProSoft Electron 3.16 vs HIS Clínica

**Fuente:** Código fuente del aplicativo instalado en `C:\PROSOFT` (aplicativos `Hiclin.exe` y `Salud.exe`, Electron v3.16.41, extraídos y analizados).

---

## 1. Arquitectura del software actual (y por qué ganamos)

| Aspecto | ProSoft Electron 3.16 | Nuestro HIS Clínica |
|---|---|---|
| Frontend | Electron + jQuery + HTML estático (197 + 578 pantallas con nombres tipo `HC905A.html`) | React + TypeScript, componentes reutilizables |
| Conexión a datos | **MySQL conectado DIRECTAMENTE desde el cliente** (`mysql.createConnection` en el código del app) | API REST con JWT — el cliente nunca toca la base de datos |
| Seguridad | ⚠️ Credenciales de BD dentro del ejecutable que cualquier técnico puede extraer | Credenciales solo en el servidor, tokens por sesión con roles |
| Plataforma | Solo Windows (instalador por máquina) | Web: funciona en PC, tablet y celular |
| Despliegue | Cada máquina instala el app + config.json apunta a IP del servidor | Un navegador y listo; multi-sede nativo |

**Argumento comercial clave:** el software actual expone la base de datos MySQL completa al escritorio de cada usuario. Nuestro modelo es arquitectónicamente superior y lo podemos demostrar.

**Dato de config.json:** se conectan a un servidor remoto `181.58.33.130`, sucursal `01` → confirma que hoy operan con conexiones remotas directas a la BD (lentas y vulnerables).

## 2. Funcionalidades del actual que debemos implementar

### 🔴 Prioridad alta (salud mental + legal)

| Función (pantallas encontradas) | Qué es | Plan |
|---|---|---|
| **Escalas clínicas** (`CALL_PLUTCHIK`, `CALL_MINIMENTAL`, `CALL_GAD_2`, `CALL_BARTHEL`, `CALL_LAWTON_BRODY`, `CALL_ZARIT`, `CALL_AUDIT`, `CALL_SRQ`, `CALL_APGAR`, `CALL_ASSIST`, `CALL_AUTISMO`, `CALL_WHOLEY`) | Instrumentos valorados que se aplican en la consulta y quedan en la HC | Módulo de escalas clínicas parametrizables: el médico aplica la escala, se calcula el puntaje e interpretación y queda en la historia. **Para salud mental son esenciales:** Plutchik (riesgo suicida), Mini-Mental, GAD-7/PHQ-9, AUDIT |
| **Consentimientos informados** (`CONSEN_INF`, `CALL_CONSEN_INF`, `REIMP_CONSENT`, `CONTROL_CONSENT`, `CUPS_CONSEN`) | Consentimiento con paciente, acompañante, testigo, parentesco, firma y novedad; vinculados a procedimientos CUPS | Módulo completo: catálogo de consentimientos, firma digital, testigo, reimpresión, control de cuáles están firmados |
| **Cierre de HC + auditoría** (`CERRAR-HIS`, `HC_LOGS`) | La historia se cierra y ya no se edita; todo queda registrado | Bloqueo de HC cerrada + tabla de auditoría inmutable (quién, qué, cuándo) |
| **Impresión de HC** (`_impresionesHiclin.js`, submenu impresión) | PDF de la historia completa | Generación de PDF de HC con formato profesional |
| **Firmas electrónicas** (`CALL_VENTANA_FIRMAS`, carpeta `DATOS/FIRMAS`) | Firma del profesional que se estampa en cada documento | Sello/firma del profesional en notas y consentimientos |

### 🟡 Prioridad media

| Función | Pantallas | Plan |
|---|---|---|
| Notas de terapia/nutrición y otros profesionales | menú PRINCIPAL item 2 | Notas por tipo de profesional (psicología, TO, trabajo social, nutrición) |
| Gráficas de signos vitales | `hc_graf_signos_vitales` | Gráfica de evolución de signos vitales por paciente |
| WhatsApp | `CONSUL_WHATSAPP` | Recordatorios de citas por WhatsApp (API de WhatsApp Business) |
| Digiturno / sala de espera | `CALL_VENTANA_DIGITURNO`, `TURNOS_DIGI`, `SALAS_ESPERA`, `CREAR_TURNO` | Turnos en pantalla: el paciente toma número y se llama en TV |
| Lista de espera y citas web | `control_lista_espera`, `CONTROLAR_CITAS_WEB`, `ASIGNAR_CITAS_ESPERA`, `ESPERA_CITA_PACI` | Lista de espera + portal de citas en línea |
| Anexos / radicación de cuentas | `ANEXOS_ENTID`, `control_anexos`, `exportar_anexos_entid` | Back office de facturación: radicar cuentas con soportes a EPS |
| Dashboards | `DASHBOARD_POWERBI_*` (4 pantallas) | Dashboards nativos (mejor que depender de Power BI) |
| Interoperabilidad | `interoperabilidad.html`, `Estadistica interoperabilidad` | Intercambio de HC Res. 1888 |
| Despacho farmacia | `DESPACHO_FARMACIA` | Dispensación por paciente (fase 2 con inventarios) |
| Inventario | ~70 pantallas `INV*` | Kardex, entradas/salidas, bodega (fase 2) |

### ⚪ Fase posterior
- AIEPI (ya conocido del sitio web), vacunas, partograma, programa de gestantes
- Cirugía (`CIR*`, salas), hospitalización avanzada (balance de líquidos `admin_liquidos`)
- Odontología (módulo `ODONTO` completo), RX (imagenología), LAB (laboratorio)
- Contabilidad (`CONTAB`), costos, servicios públicos, bar/restaurante (fuera del alcance salud)

## 3. Estructura de carpetas que usa el sistema actual (para migración)

```
C:\PROSOFT\
├── config.json        → IP del servidor (181.58.33.130), módulo HIC, sucursal 01
├── DATOS/FIRMAS/      → firmas escaneadas de los profesionales
├── EXPORTAR/ IMPORTAR/ MASIVO/ → procesos de carga/descarga masiva (¡útiles para migrar!)
├── LOGOS/ GALERIA/    → logos por clínica, imágenes asociadas a pacientes
└── ELECTRON/          → Hiclin.exe (HC) y Salud.exe (administrativo)
```

La carpeta `IMPORTAR` y `MASIVO` confirman que ProSoft usa procesos de carga masiva — la migración de datos será por archivos planos/Excel.

## 4. Actualización al plan de sprints

**Sprint 3 (ajustado con estos hallazgos):**
1. Escalas clínicas parametrizables (empezando por Plutchik, PHQ-9/GAD-7, Mini-Mental — las esenciales de salud mental)
2. Notas de enfermería y notas de otros profesionales (psicología, terapia, nutrición)
3. Consentimientos informados con firma y testigo
4. Cierre de historia clínica + auditoría de cambios
5. Ficha de paciente ampliada (ocupación, etnia, acudiente, estado de HC)

**Sprint 4:** PDF de historia clínica, firmas de profesionales, gráficas de signos vitales, referencia/contrarreferencia.

**Sprint 5:** WhatsApp, lista de espera, dashboards nativos, validación RIPS SISPRO.

**Sprint 6:** producción (despliegue, migración, UAT, capacitación).
