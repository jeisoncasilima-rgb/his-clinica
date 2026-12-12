// Cliente HTTP simple con manejo de token JWT

const TOKEN_KEY = "his_token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// Etiquetas en español para los mensajes de validación (zod)
const ETIQUETAS_CAMPO: Record<string, string> = {
  tipoDocumento: "tipo de documento",
  numeroDocumento: "número de documento",
  primerNombre: "primer nombre",
  primerApellido: "primer apellido",
  fechaNacimiento: "fecha de nacimiento",
  motivoConsulta: "motivo de consulta",
  enfermedadActual: "enfermedad actual",
  diagnosticoPrincipal: "diagnóstico principal (CIE-10)",
  admisionId: "admisión",
  pacienteId: "paciente",
  profesionalId: "profesional",
  fechaHora: "fecha/hora",
  codigoEscala: "escala",
  respuestas: "respuestas",
  contenido: "contenido de la nota",
  plantillaId: "consentimiento",
  institucion: "institución",
  resumenClinico: "resumen clínico",
  diagnostico: "diagnóstico",
  password: "contraseña",
  email: "correo electrónico",
  nombreCompleto: "nombre completo",
  descripcion: "descripción",
  valorUnitario: "valor unitario",
  items: "ítems de la factura",
};

function mensajeValidacion(detalles: unknown): string | null {
  const fe = (detalles as { fieldErrors?: Record<string, string[]> | null })?.fieldErrors;
  if (!fe || Object.keys(fe).length === 0) return null;
  const partes = Object.entries(fe).map(([campo, errores]) => {
    const etiqueta = ETIQUETAS_CAMPO[campo] ?? campo;
    const razon = (errores ?? []).join(", ");
    // Traducir razones comunes de zod
    const razonEs = razon
      .replace(/Required/gi, "es obligatorio")
      .replace(/String must contain at least \d+ character\(s\)/gi, "está vacío")
      .replace(/Invalid input: expected number, received NaN/gi, "debe ser un número")
      .replace(/Invalid email/gi, "formato de correo inválido");
    return `${etiqueta}: ${razonEs}`;
  });
  return `Revisa estos campos → ${partes.join(" · ")}`;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(path, { ...options, headers });

  if (res.status === 401) {
    setToken(null);
    window.location.href = "/login";
    throw new ApiError(401, "Sesión expirada");
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Si la respuesta trae detalles de validación, mostrar el campo exacto que falló
    const detalle = mensajeValidacion(data.detalles);
    throw new ApiError(res.status, detalle || data.error || `Error ${res.status}`);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "POST", body: JSON.stringify(body) }),
  put: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PUT", body: JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PATCH", body: JSON.stringify(body) }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};
