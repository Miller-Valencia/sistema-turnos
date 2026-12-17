/**
 * Listas fijas, iguales para TODOS los equipos.
 * Las zonas, los puestos y el personal son de cada equipo: llegan desde api.js
 * (en modo demo salen de demo.js; con backend, de la base de datos).
 */

/** Qué puede pasar con una persona en un día */
const TIPOS_DIA = Object.freeze({
  TURNO: "TURNO",
  DESCANSO: "DESCANSO",
  AUSENCIA: "AUSENCIA",
});

/**
 * Tipos de ausencia: al marcar una ausencia hay que elegir uno.
 * En la asignación se guarda el "id" (campo tipoAusencia); el "nombre" es lo que se ve.
 */
const TIPOS_AUSENCIA = [
  { id: "INCAPACIDAD", nombre: "Incapacidad" },
  { id: "SALARIO_EMOCIONAL", nombre: "Salario emocional" },
  { id: "CALAMIDAD", nombre: "Calamidad" },
  { id: "PERMISO_SINDICAL", nombre: "Permiso sindical" },
  { id: "LICENCIA", nombre: "Licencia" }, // Aplica para todo tipo de licencias
  { id: "PAUSAS_QUE_INSPIRAN", nombre: "Pausas que inspiran" },
  { id: "VIERNES_CORTO", nombre: "Viernes corto" },
  { id: "VACACIONES", nombre: "Vacaciones" },
];

/** Estados de una solicitud de préstamo entre equipos */
const ESTADOS_PRESTAMO = Object.freeze({
  PENDIENTE: "PENDIENTE",
  APROBADO: "APROBADO",
  RECHAZADO: "RECHAZADO",
});

/** Lo que un trabajador le puede pedir a su líder */
const TIPOS_SOLICITUD = Object.freeze({
  CAMBIO_HORARIO: "CAMBIO_HORARIO", // otro horario ese día (mismo puesto)
  DIA_LIBRE: "DIA_LIBRE", // no trabajar ese día (queda como descanso)
  INTERCAMBIO: "INTERCAMBIO", // cambiar lo de un día (o dos) con un compañero
  AUSENCIA: "AUSENCIA", // incapacidad, calamidad, permiso...
});

/**
 * Estados de una solicitud:
 * INTERCAMBIO: ESPERA_COMPANERO -> (el compañero acepta) PENDIENTE -> APROBADA / RECHAZADA
 * Los demás:   PENDIENTE -> APROBADA / RECHAZADA
 * Mientras esté abierta, quien la pidió la puede CANCELAR.
 */
const ESTADOS_SOLICITUD = Object.freeze({
  ESPERA_COMPANERO: "ESPERA_COMPANERO",
  PENDIENTE: "PENDIENTE",
  APROBADA: "APROBADA",
  RECHAZADA: "RECHAZADA",
  CANCELADA: "CANCELADA",
});

/** Roles de quien inicia sesión */
const ROLES = Object.freeze({
  ADMIN: "ADMIN", // ve todos los equipos, crea equipos y líderes, hace traslados
  LIDER: "LIDER", // programa solo su equipo
  COLABORADOR: "COLABORADOR", // ve su propio horario publicado y hace solicitudes
});
