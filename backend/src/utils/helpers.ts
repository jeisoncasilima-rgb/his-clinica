import { Paciente } from "@prisma/client";

export function nombreCompletoPaciente(p: Paciente): string {
  return [p.primerNombre, p.segundoNombre, p.primerApellido, p.segundoApellido]
    .filter(Boolean)
    .join(" ");
}

/** Calcula la edad en años a partir de la fecha de nacimiento */
export function edadAnios(fechaNacimiento: Date): number {
  const hoy = new Date();
  let edad = hoy.getFullYear() - fechaNacimiento.getFullYear();
  const m = hoy.getMonth() - fechaNacimiento.getMonth();
  if (m < 0 || (m === 0 && hoy.getDate() < fechaNacimiento.getDate())) edad--;
  return edad;
}

/** Mapea tipo de documento del sistema al código RIPS */
export function tipoDocARips(tipo: string): string {
  const mapa: Record<string, string> = {
    CC: "CC",
    TI: "TI",
    CE: "CE",
    RC: "RC",
    PA: "PA",
    MS: "MS",
    AS: "AS",
    PT: "PT",
  };
  return mapa[tipo] || "CC";
}

/** Mapea sexo del sistema al código RIPS */
export function sexoARips(sexo: string): string {
  return sexo === "MASCULINO" ? "M" : sexo === "FEMENINO" ? "F" : "I";
}

/** Genera el siguiente número de factura: FAC-0001, FAC-0002... */
export function numeroFactura(consecutivo: number): string {
  return `FAC-${String(consecutivo).padStart(4, "0")}`;
}
