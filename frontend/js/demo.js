
/**
 * DATOS DE PRUEBA (modo demo): hacen las veces de la base de datos mientras no hay backend.
 * Solo los lee api.js. Cuando exista el backend, este archivo desaparece.
 *
 * Una sede (el parque) con varios equipos. Cada equipo tiene su líder,
 * sus zonas, sus puestos y su personal.
 *
 * Equipos:
 *   1. Limpieza
 *   2. Financiera
 *   3. Prestación de servicios
 *   4. Jardinería
 *   5. Logística
 *
 * Los IDs de zonas y puestos se organizan por rangos:
 *   - Limpieza: 1-99
 *   - Financiera: 101-199
 *   - Prestación de servicios: 201-299
 *   - Jardinería: 301-399
 *   - Logística: 401-499
 */


/* ============================================================
   EQUIPO 1: LIMPIEZA
   ============================================================ */

/**
 * Los puestos NO tienen horario: el horario se escribe en cada asignación.
 * "fijo: true": el puesto es de una persona. Solo lo puede ocupar quien lo tenga en
 * "puestosPermitidos" (personal.js), y si esa persona descansa NO cuenta como "sin cubrir".
 */
const ZONAS_LIMPIEZA = [
  { id: 1, nombre: "CAT" },
  { id: 2, nombre: "Tutucán" },
  { id: 3, nombre: "Zona 1 y 2" },
  { id: 4, nombre: "Espacios educación" },
  { id: 5, nombre: "Administración" },
  { id: 6, nombre: "Zona transporte" },
  { id: 7, nombre: "Hidrolavado" },
  { id: 8, nombre: "Ruteo zona transporte y Tutucán" },
  { id: 9, nombre: "Líder" },
  { id: 10, nombre: "Aprendiz" },
  { id: 11, nombre: "Trampa grasa" },
];

const PUESTOS_LIMPIEZA = [
  // CAT
  { id: 1, nombre: "CAT Principal", zonaId: 1, actividades: ["Barrer y trapear", "Vaciar canecas"] },
  { id: 2, nombre: "CAT Tutucán", zonaId: 1 },
  // Tutucán
  { id: 3, nombre: "Tutucán AM", zonaId: 2 },
  { id: 4, nombre: "Tutucán PM", zonaId: 2 },
  { id: 5, nombre: "Casa de convenciones", zonaId: 2 },
  // Zona 1 y 2
  { id: 6, nombre: "Soplado Zona 1 y 2", zonaId: 3 },
  { id: 7, nombre: "Ruteo Zona 1 y 2", zonaId: 3 },
  { id: 8, nombre: "Baño zona húmeda AM", zonaId: 3 },
  { id: 9, nombre: "Baño zona húmeda PM", zonaId: 3 },
  { id: 10, nombre: "Terrazas", zonaId: 3 },
  { id: 11, nombre: "Lavado profundo de turco", zonaId: 3 },
  { id: 12, nombre: "Gimnasio AM", zonaId: 3 },
  { id: 13, nombre: "Gimnasio PM", zonaId: 3 },
  { id: 14, nombre: "Preescolar", zonaId: 3 },
  { id: 15, nombre: "Comedor preescolar", zonaId: 3 },
  { id: 16, nombre: "Zona dos", zonaId: 3 },
  { id: 17, nombre: "Limpieza de caja y cañuelas", zonaId: 3 },
  { id: 18, nombre: "Casetas", zonaId: 3 },
  // Espacios educación
  { id: 19, nombre: "Espacios educación", zonaId: 4 },
  // Administración
  { id: 20, nombre: "Limpieza rotonda", zonaId: 5 },
  { id: 21, nombre: "Administración", zonaId: 5 },
  // Zona transporte
  { id: 22, nombre: "Zona transporte", zonaId: 6 },
  { id: 23, nombre: "Soplado zona transporte y Tutucán", zonaId: 6 },
  // Zonas de un solo puesto
  { id: 24, nombre: "Hidrolavado", zonaId: 7, actividades: ["Hidrolavar pisos", "Revisar mangueras"] },
  { id: 25, nombre: "Ruteo zona transporte y Tutucán", zonaId: 8 },
  { id: 26, nombre: "Líder", zonaId: 9, fijo: true },
  { id: 27, nombre: "Aprendiz", zonaId: 10, fijo: true },
  { id: 28, nombre: "Trampa grasa", zonaId: 11 },
];


/* ============================================================
   LAS DEMÁS ÁREAS: DATOS DE PRUEBA
   ============================================================ */

const AREAS_DE_PRUEBA = [
  {
    id: 2,
    horarios: {
      AM: { 8: "07:30", 9: "07:30" },
      DIA: { 8: "08:30", 9: "08:30" },
      PM: { 8: "12:00", 9: "11:30" }
    },
    nombre: "Financiera",
    zonas: [
      { id: 101, nombre: "Cajas" }
    ],
    puestos: [
      { id: 101, nombre: "Caja principal", zonaId: 101 },
      { id: 102, nombre: "Caja taquilla", zonaId: 101 }
    ],
    personas: 5
  },
  {
    id: 3,
    horarios: {
      AM: { 8: "07:00", 9: "07:00" },
      DIA: { 8: "09:00", 9: "09:00" },
      PM: { 8: "12:30", 9: "11:30" }
    },
    nombre: "Prestación de servicios",
    zonas: [
      { id: 201, nombre: "Atracciones mecánicas" }
    ],
    puestos: [
      { id: 201, nombre: "Megadrop", zonaId: 201 },
      { id: 202, nombre: "Carros chocones", zonaId: 201 },
      { id: 203, nombre: "Carrusel", zonaId: 201 }
    ],
    personas: 5
  },
  {
    id: 4,
    horarios: {
      AM: { 8: "06:30", 9: "06:30" },
      DIA: { 8: "08:00", 9: "08:00" },
      PM: { 8: "12:00", 9: "11:30" }
    },
    nombre: "Jardinería",
    zonas: [
      { id: 301, nombre: "Zonas verdes" },
      { id: 302, nombre: "Vivero" }
    ],
    puestos: [
      { id: 301, nombre: "Poda zona norte", zonaId: 301 },
      { id: 302, nombre: "Poda zona sur", zonaId: 301 },
      { id: 303, nombre: "Riego", zonaId: 301 },
      { id: 304, nombre: "Vivero", zonaId: 302 }
    ],
    personas: 5
  },
  {
    id: 5,
    horarios: {
      AM: { 8: "06:00", 9: "06:00" },
      DIA: { 8: "08:00", 9: "08:00" },
      PM: { 8: "12:00", 9: "11:30" }
    },
    nombre: "Logística",
    zonas: [
      { id: 401, nombre: "Eventos" },
      { id: 402, nombre: "Bodega" }
    ],
    puestos: [
      { id: 401, nombre: "Montaje de eventos", zonaId: 401 },
      { id: 402, nombre: "Bodega", zonaId: 402 },
      { id: 403, nombre: "Transporte interno", zonaId: 402 }
    ],
    personas: 5
  }
];


/**
 * Crea personas inventadas combinando nombres y apellidos de una lista.
 * "primeraPersona" es cuántas personas inventadas se crearon antes (en las áreas anteriores):
 * así cada persona tiene un número k distinto en TODA la sede, y con 12 nombres y 12 apellidos
 * salen hasta 144 combinaciones sin repetir.
 */
function personasInventadas(cantidad, primerId, primeraPersona) {
  const nombres = ["Andrea", "Bernardo", "Camila", "Diego", "Elena", "Fabián", "Gloria", "Hernán", "Isabel", "Jorge", "Karen", "Lucas"];
  const apellidos = ["Arango", "Bedoya", "Cano", "Duque", "Escobar", "Franco", "Giraldo", "Henao", "Isaza", "Jaramillo", "Londoño", "Montoya"];

  const sinTilde = (texto) =>
    texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

  return Array.from({ length: cantidad }, (_, i) => {
    const k = primeraPersona + i; // número de esta persona en toda la sede: 0, 1, 2...
    const vuelta = Math.floor(k / nombres.length); // cada 12 personas se repite el nombre...
    const nombre = nombres[k % nombres.length];
    // ...pero en cada vuelta el apellido se corre uno: el nombre completo nunca se repite
    const apellido = apellidos[(k * 5 + vuelta) % apellidos.length];

    return {
      id: primerId + i,
      nombre: `${nombre} ${apellido} (prueba)`,
      correo: `${sinTilde(nombre)}.${sinTilde(apellido)}.${primerId + i}@demo.test`,
    };
  });
}


/** Las horas de entrada de config.js, en el formato de los equipos. */
function entradasDeConfig() {
  const entradas = {};

  for (const [jornada, porHoras] of Object.entries(CONFIG.HORARIOS_JORNADA)) {
    entradas[jornada] = {
      8: porHoras[8].horaInicio,
      9: porHoras[9].horaInicio
    };
  }

  return entradas;
}


/* ============================================================
   LA "BASE DE DATOS" COMPLETA
   ============================================================ */

/**
 * Arma todas las tablas. Cada fila lleva el id de su equipo (equipoId),
 * igual que tendrá la base de datos del backend.
 */
function crearDatosDemo() {
  const conEquipo = (lista, equipoId) =>
    lista.map((fila) => ({ ...fila, equipoId }));

  // personal.js tiene los datos reales de Limpieza; si no existe, queda vacío.
  const personalReal = typeof PERSONAL === "undefined" ? [] : PERSONAL;

  // Usuario 1: administrador. Los demás usuarios son líderes de prueba.
  const areas = [
    { id: 1, nombre: "Limpieza" },
    ...AREAS_DE_PRUEBA
  ];

  const usuarios = [
    {
      id: 1,
      nombre: "Administración General",
      correo: "admin@demo.test",
      rol: "ADMIN",
      equipoId: null
    },

    // En modo demo NO se revisa la contraseña: eso lo hará el backend.
    ...areas.map((area) => ({
      id: area.id + 1,
      nombre: `Líder ${area.nombre}`,
      // "Prestaci\u00f3n de servicios" -> "lider.prestacion.de.servicios@demo.test" (sin tildes ni espacios)
      correo: `lider.${area.nombre.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, ".")}@demo.test`,
      rol: "LIDER",
      equipoId: area.id,
    })),
  ];

  return {
    equipos: areas.map((area) => ({
      id: area.id,
      nombre: area.nombre,
      liderId: area.id + 1,
      horarios: area.horarios ?? entradasDeConfig(),
    })),

    usuarios,

    zonas: [
      ...conEquipo(ZONAS_LIMPIEZA, 1),
      ...AREAS_DE_PRUEBA.flatMap((area) =>
        conEquipo(area.zonas, area.id)
      ),
    ],

    puestos: [
      ...conEquipo(PUESTOS_LIMPIEZA, 1),
      ...AREAS_DE_PRUEBA.flatMap((area) =>
        conEquipo(area.puestos, area.id)
      ),
    ],

    // equipoId representa el equipo actual del colaborador.
    colaboradores: [
      ...conEquipo(personalReal, 1),
      // Cupos de APOYO de Limpieza: cada día llega gente distinta de una empresa tercera
      // (casi siempre 2; el líder agrega más desde el calendario si llegan 3 o 4).
      // No son personal (sin correo ni límite de horas): son filas del calendario.
      // Ids 9001+: fuera de los rangos del personal (Limpieza 1-99, los demás 101-599)
      { id: 9001, nombre: "Apoyo 1", apoyo: true, equipoId: 1 },
      { id: 9002, nombre: "Apoyo 2", apoyo: true, equipoId: 1 },
      ...AREAS_DE_PRUEBA.flatMap((area, indice) =>
        conEquipo(
          personasInventadas(
            area.personas,
            (area.id - 1) * 100 + 1,
            // cuántas personas inventadas tienen las áreas anteriores
            AREAS_DE_PRUEBA.slice(0, indice).reduce((total, anterior) => total + anterior.personas, 0)
          ),
          area.id
        )
      ),
    ],
  };
}
