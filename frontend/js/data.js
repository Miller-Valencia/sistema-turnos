/**
 * Datos base de la app (modo demo).
 * Fuente: zonas y puestos definidos por el equipo (Libro1.xlsx).
 * Los puestos NO tienen horario: el horario se escribe en cada asignación.
 */

const ZONAS = [
  { id: 1,  nombre: "CAT" },
  { id: 2,  nombre: "Tutucán" },
  { id: 3,  nombre: "Zona 1 y 2" },
  { id: 4,  nombre: "Espacios educación" },
  { id: 5,  nombre: "Administración" },
  { id: 6,  nombre: "Zona transporte" },
  { id: 7,  nombre: "Hidrolavado" },
  { id: 8,  nombre: "Ruteo zona transporte y Tutucán" },
  { id: 9,  nombre: "Líder" },
  { id: 10, nombre: "Aprendiz" },
  { id: 11, nombre: "Trampa grasa" },
];

const PUESTOS = [
  // CAT
  { id: 1,  nombre: "CAT Principal",                  zonaId: 1 },
  { id: 2,  nombre: "CAT Tutucán",                    zonaId: 1 },
  // Tutucán
  { id: 3,  nombre: "Tutucán AM",                     zonaId: 2 },
  { id: 4,  nombre: "Tutucán PM",                     zonaId: 2 },
  { id: 5,  nombre: "Casa de convenciones",           zonaId: 2 },
  // Zona 1 y 2
  { id: 6,  nombre: "Soplado Zona 1 y 2",             zonaId: 3 },
  { id: 7,  nombre: "Ruteo Zona 1 y 2",               zonaId: 3 },
  { id: 8,  nombre: "Baño zona húmeda AM",            zonaId: 3 },
  { id: 9,  nombre: "Baño zona húmeda PM",            zonaId: 3 },
  { id: 10, nombre: "Terrazas",                       zonaId: 3 },
  { id: 11, nombre: "Lavado profundo de turco",       zonaId: 3 },
  { id: 12, nombre: "Gimnasio AM",                    zonaId: 3 },
  { id: 13, nombre: "Gimnasio PM",                    zonaId: 3 },
  { id: 14, nombre: "Preescolar",                     zonaId: 3 },
  { id: 15, nombre: "Comedor preescolar",             zonaId: 3 },
  { id: 16, nombre: "Zona dos",                       zonaId: 3 },
  { id: 17, nombre: "Limpieza de caja y cañuelas",    zonaId: 3 },
  { id: 18, nombre: "Casetas",                        zonaId: 3 },
  // Espacios educación
  { id: 19, nombre: "Espacios educación",             zonaId: 4 },
  // Administración
  { id: 20, nombre: "Limpieza rotonda",               zonaId: 5 },
  { id: 21, nombre: "Administración",                 zonaId: 5 },
  // Zona transporte
  { id: 22, nombre: "Zona transporte",                zonaId: 6 },
  { id: 23, nombre: "Soplado zona transporte y Tutucán", zonaId: 6 },
  // Zonas de un solo puesto
  { id: 24, nombre: "Hidrolavado",                    zonaId: 7 },
  { id: 25, nombre: "Ruteo zona transporte y Tutucán", zonaId: 8 },
  { id: 26, nombre: "Líder",                          zonaId: 9 },
  { id: 27, nombre: "Aprendiz",                       zonaId: 10 },
  { id: 28, nombre: "Trampa grasa",                   zonaId: 11 },
];

/** Qué puede pasar con una persona en un día */
const TIPOS_DIA = Object.freeze({
  TURNO: "TURNO",
  DESCANSO: "DESCANSO",
  AUSENCIA: "AUSENCIA",
});