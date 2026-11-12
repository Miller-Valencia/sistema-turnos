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
  { id: "VACACIONES", nombre: "Vacaciones" },
];

/** Estados de una solicitud de préstamo entre equipos */
const ESTADOS_PRESTAMO = Object.freeze({
  PENDIENTE: "PENDIENTE",
  APROBADO: "APROBADO",
  RECHAZADO: "RECHAZADO",
});

/** Roles de quien inicia sesión */
const ROLES = Object.freeze({
  ADMIN: "ADMIN", // ve todos los equipos, crea equipos y líderes, hace traslados
  LIDER: "LIDER", // programa solo su equipo
});
