/**
 * Pruebas de las reglas de la api (js/api.js): lo que el backend también tendrá que cumplir.
 *
 * Correr desde la carpeta frontend (las dos pruebas juntas):
 *   node --test pruebas/generador.test.js pruebas/api.test.js
 *
 * Usan personal INVENTADO: nunca cargan js/personal.js (datos reales).
 * Las fechas son siempre de la próxima semana, para que nunca queden "en el pasado".
 */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

/** Los archivos que necesita la api, en el mismo orden que en index.html */
const ARCHIVOS = ["config.js", "horas.js", "fechas.js", "data.js", "demo.js", "api.js"];

/**
 * Carga la api en un "navegador de mentira" con 3 personas inventadas en Limpieza (equipo 1):
 *   1 Ana: NO puede hacer Hidrolavado (puesto 24)
 *   2 Beto: sin restricciones
 *   3 Caro: líder fija (solo el puesto 26)
 * Ana y Beto tienen correo para poder pedir intercambios.
 */
function cargarApi() {
  const contexto = vm.createContext({ console, structuredClone });
  vm.runInContext(
    `const PERSONAL = [
      { id: 1, nombre: "Ana Prueba", correo: "ana@demo.test", puestosNoPermitidos: [24] },
      { id: 2, nombre: "Beto Prueba", correo: "beto@demo.test" },
      { id: 3, nombre: "Caro Prueba", puestosPermitidos: [26] },
    ];`,
    contexto
  );
  for (const archivo of ARCHIVOS) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", archivo), "utf8"), contexto, { filename: archivo });
  }
  return vm.runInContext("api", contexto);
}

/** Un día de la próxima semana (0 = lunes), en "AAAA-MM-DD" */
function diaProximaSemana(indice) {
  const lunes = new Date();
  lunes.setHours(0, 0, 0, 0);
  lunes.setDate(lunes.getDate() - ((lunes.getDay() + 6) % 7) + 7 + indice);
  const dosDigitos = (n) => String(n).padStart(2, "0");
  return `${lunes.getFullYear()}-${dosDigitos(lunes.getMonth() + 1)}-${dosDigitos(lunes.getDate())}`;
}

const turno = (personaId, fecha, puestoId, equipoId = 1) => ({
  personaId, fecha, tipo: "TURNO", puestoId, horaInicio: "06:00", horaFin: "14:30", tipoAusencia: null, equipoId,
});

/* ============================================================
   INTERCAMBIOS Y RESTRICCIONES
   ============================================================ */

test("un intercambio no puede dejar a nadie en un puesto que tiene restringido (al pedirlo)", async () => {
  const api = cargarApi();
  const dia = diaProximaSemana(0);
  await api.guardarAsignacion(turno(1, dia, 3)); // Ana en Tutucán AM
  await api.guardarAsignacion(turno(2, dia, 24)); // Beto en Hidrolavado (Ana no puede)

  await assert.rejects(
    api.crearSolicitud(1, { tipo: "INTERCAMBIO", fecha: dia, companeroId: 2, fechaCompanero: dia }),
    // El mensaje al trabajador NO dice quién ni qué puesto (puede ser por salud)
    (error) => error.message.includes("no es posible") && !error.message.includes("Ana") && !error.message.includes("Hidrolavado")
  );
});

test("un intercambio no se puede aprobar si los puestos cambiaron y ahora uno queda restringido", async () => {
  const api = cargarApi();
  const dia = diaProximaSemana(1);
  await api.guardarAsignacion(turno(1, dia, 3));
  await api.guardarAsignacion(turno(2, dia, 5)); // al pedirlo, Beto está en un puesto que Ana sí puede
  const solicitud = await api.crearSolicitud(1, { tipo: "INTERCAMBIO", fecha: dia, companeroId: 2, fechaCompanero: dia });
  await api.responderIntercambio(solicitud.id, 2, true);

  // Antes de que el líder responda, Beto pasa a Hidrolavado
  await api.guardarAsignacion(turno(2, dia, 24));

  // Al líder sí se le dice quién y qué puesto: él conoce las restricciones de su equipo
  await assert.rejects(api.responderSolicitud(solicitud.id, true, 2), /Ana Prueba no puede hacer Hidrolavado/);
  // Y no cambió nada en el calendario
  const ana = (await api.listarAsignaciones(1, dia, dia)).find((a) => a.personaId === 1);
  assert.equal(ana.puestoId, 3);
});

test("un intercambio sin restricciones se aprueba y cada uno queda con lo del otro", async () => {
  const api = cargarApi();
  const dia = diaProximaSemana(2);
  await api.guardarAsignacion(turno(1, dia, 3));
  await api.guardarAsignacion(turno(2, dia, 5));
  const solicitud = await api.crearSolicitud(1, { tipo: "INTERCAMBIO", fecha: dia, companeroId: 2, fechaCompanero: dia });
  await api.responderIntercambio(solicitud.id, 2, true);
  await api.responderSolicitud(solicitud.id, true, 2);

  const del = async (personaId) => (await api.listarAsignaciones(1, dia, dia)).find((a) => a.personaId === personaId).puestoId;
  assert.equal(await del(1), 5);
  assert.equal(await del(2), 3);
});

/* ============================================================
   PRÉSTAMOS
   ============================================================ */

test("no se puede aprobar el préstamo de alguien que ya fue desactivado", async () => {
  const api = cargarApi();
  const dia = diaProximaSemana(3);
  // Limpieza pide a la persona 101 (Financiera, equipo 2; ver AREAS_DE_PRUEBA en demo.js)
  const prestamo = await api.solicitarPrestamo({
    colaboradorId: 101, fecha: dia, equipoDestinoId: 1, puestoId: 3, horaInicio: "06:00", horaFin: "14:30", solicitadoPor: 2,
  });
  await api.cambiarEstadoColaborador(101, false); // su líder la desactiva antes de responder

  await assert.rejects(api.responderPrestamo(prestamo.id, true, 3), /ya no está activa/);
  const asignaciones = await api.listarAsignaciones(1, dia, dia);
  assert.equal(asignaciones.some((a) => a.personaId === 101), false, "No debe quedar con turno");
  // Rechazarla sí se puede
  await api.responderPrestamo(prestamo.id, false, 3);
});

test("no se puede aprobar el préstamo de alguien que ya fue trasladado a otro equipo", async () => {
  const api = cargarApi();
  const dia = diaProximaSemana(4);
  const prestamo = await api.solicitarPrestamo({
    colaboradorId: 102, fecha: dia, equipoDestinoId: 1, puestoId: 3, horaInicio: "06:00", horaFin: "14:30", solicitadoPor: 2,
  });
  await api.trasladarColaborador(102, 4); // pasa de Financiera (2) a Jardinería (4)

  await assert.rejects(api.responderPrestamo(prestamo.id, true, 3), /fue trasladada/);
});

test("un préstamo válido se aprueba y el turno queda en el equipo que lo pidió", async () => {
  const api = cargarApi();
  const dia = diaProximaSemana(5);
  const prestamo = await api.solicitarPrestamo({
    colaboradorId: 103, fecha: dia, equipoDestinoId: 1, puestoId: 3, horaInicio: "06:00", horaFin: "14:30", solicitadoPor: 2,
  });
  await api.responderPrestamo(prestamo.id, true, 3);

  const turnoPrestado = (await api.listarAsignaciones(1, dia, dia)).find((a) => a.personaId === 103);
  assert.equal(turnoPrestado.equipoId, 1);
  assert.equal(turnoPrestado.puestoId, 3);
});

test("no se puede pedir prestado a nadie para un puesto fijo (Líder)", async () => {
  const api = cargarApi();
  const dia = diaProximaSemana(2);
  // Puesto 26 = Líder de Limpieza (fijo): si falta, nadie lo reemplaza
  const candidatos = await api.buscarPrestables({ equipoId: 1, fecha: dia, horas: 8, puestoId: 26 });
  assert.equal(candidatos.length, 0, "No debe ofrecer a nadie para un puesto fijo");

  await assert.rejects(
    api.solicitarPrestamo({
      colaboradorId: 101, fecha: dia, equipoDestinoId: 1, puestoId: 26, horaInicio: "06:00", horaFin: "14:30", solicitadoPor: 2,
    }),
    /puesto fijo/
  );
});

test("para un puesto normal sí aparecen personas de otros equipos para pedir prestadas", async () => {
  const api = cargarApi();
  const candidatos = await api.buscarPrestables({ equipoId: 1, fecha: diaProximaSemana(2), horas: 8, puestoId: 3 });
  assert.ok(candidatos.length > 0, "Debe haber candidatos para Tutucán AM");
  assert.ok(candidatos.every((c) => c.persona.equipoId !== 1), "Solo personas de otros equipos");
});

test("no se puede pedir un préstamo para un puesto de otro equipo", async () => {
  const api = cargarApi();
  await assert.rejects(
    api.solicitarPrestamo({
      colaboradorId: 101, fecha: diaProximaSemana(2), equipoDestinoId: 1, puestoId: 301, horaInicio: "06:00", horaFin: "14:30", solicitadoPor: 2,
    }),
    /no es de tu equipo/
  );
});

/* ============================================================
   OTRAS REGLAS DE SEGURIDAD
   ============================================================ */

test("un equipo no puede programar a alguien de otro equipo sin préstamo aprobado", async () => {
  const api = cargarApi();
  await assert.rejects(api.guardarAsignacion(turno(101, diaProximaSemana(0), 3, 1)), /no es de tu equipo/);
});

test("no se puede programar a alguien desactivado", async () => {
  const api = cargarApi();
  await api.cambiarEstadoColaborador(2, false);
  await assert.rejects(api.guardarAsignacion(turno(2, diaProximaSemana(0), 3)), /está desactivada/);
});

/* ============================================================
   APOYO (EMPRESA TERCERA)
   Cupos 9001 y 9002 de Limpieza (demo.js): cada día viene gente distinta
   ============================================================ */

const APOYO = 9001;

test("el apoyo no tiene límite de horas: se puede programar los 7 días de 9 h", async () => {
  const api = cargarApi();
  for (let dia = 0; dia < 7; dia++) {
    await api.guardarAsignacion({ ...turno(APOYO, diaProximaSemana(dia), 3), horaFin: "15:30" }); // 63 h en total
  }
  const semana = await api.listarAsignaciones(1, diaProximaSemana(0), diaProximaSemana(6));
  assert.equal(semana.filter((a) => a.personaId === APOYO).length, 7);
});

test("al apoyo solo se le asignan turnos (ni descanso ni ausencia)", async () => {
  const api = cargarApi();
  await assert.rejects(
    api.guardarAsignacion({ ...turno(APOYO, diaProximaSemana(0), null), tipo: "DESCANSO", horaInicio: null, horaFin: null }),
    /solo se le asignan turnos/
  );
});

test("el apoyo no es personal: no sale en la lista del equipo ni se puede prestar", async () => {
  const api = cargarApi();
  const personal = await api.listarColaboradores(1);
  assert.ok(!personal.some((c) => c.id === APOYO));
  const apoyos = await api.listarApoyos(1);
  assert.deepEqual(apoyos.map((c) => c.id), [APOYO, 9002]); // Limpieza empieza con 2 cupos

  // Financiera (equipo 2) busca a quién pedir prestado: el apoyo nunca aparece
  const prestables = await api.buscarPrestables({ equipoId: 2, fecha: diaProximaSemana(0), horas: 8, puestoId: 101 });
  assert.ok(!prestables.some((p) => p.persona?.id === APOYO || p.id === APOYO));
  await assert.rejects(
    api.solicitarPrestamo({
      colaboradorId: APOYO, fecha: diaProximaSemana(0), equipoDestinoId: 2, puestoId: 101,
      horaInicio: "06:00", horaFin: "14:30", solicitadoPor: 3,
    }),
    /no se presta/
  );
});

test("el nombre de quien vino de apoyo se guarda y lo ve el equipo en lo publicado", async () => {
  const api = cargarApi();
  const lunes = diaProximaSemana(0);
  await api.guardarAsignacion({ ...turno(APOYO, lunes, 3), nombreApoyo: "  Pedro Tercero  " });
  await api.guardarAsignacion(turno(2, lunes, 5)); // algo de Beto, para que él vea la semana

  const [guardada] = (await api.listarAsignaciones(1, lunes, lunes)).filter((a) => a.personaId === APOYO);
  assert.equal(guardada.nombreApoyo, "Pedro Tercero"); // sin espacios de sobra

  await api.publicarSemana(1, lunes, 2);
  const horario = await api.horarioDeMiEquipo(2, lunes);
  const turnoApoyo = horario.dias[0].turnos.find((t) => t.personaId === APOYO);
  assert.equal(turnoApoyo.nombre, "Pedro Tercero (apoyo)");
});

test("una persona normal no puede llevar nombre de apoyo (se ignora)", async () => {
  const api = cargarApi();
  const dia = diaProximaSemana(2);
  const guardada = await api.guardarAsignacion({ ...turno(2, dia, 5), nombreApoyo: "Otro" });
  assert.equal(guardada.nombreApoyo, undefined);
});

test("se pueden agregar filas de apoyo (si llegan 3 o 4) y el número libre se reutiliza", async () => {
  const api = cargarApi();
  const tercero = await api.agregarApoyo(1);
  assert.equal(tercero.nombre, "Apoyo 3");
  await api.agregarApoyo(1); // Apoyo 4
  assert.equal((await api.listarApoyos(1)).length, 4);

  // Varios apoyos el mismo día en el mismo puesto: cada uno en su fila
  const dia = diaProximaSemana(0);
  await api.guardarAsignacion(turno(APOYO, dia, 3));
  await api.guardarAsignacion(turno(tercero.id, dia, 4));

  await api.quitarApoyo(9002); // nunca tuvo turnos: se borra
  const otro = await api.agregarApoyo(1);
  assert.equal(otro.nombre, "Apoyo 2"); // vuelve a usar el número que quedó libre
});

test("no se puede quitar una fila de apoyo con turnos de hoy en adelante", async () => {
  const api = cargarApi();
  await api.guardarAsignacion(turno(APOYO, diaProximaSemana(1), 3));
  await assert.rejects(api.quitarApoyo(APOYO), /Quítalos del calendario primero/);
  await api.eliminarAsignacion(APOYO, diaProximaSemana(1), 1);
  await api.quitarApoyo(APOYO);
  assert.ok(!(await api.listarApoyos(1)).some((a) => a.id === APOYO));
});

/* ============================================================
   ERRORES ENCONTRADOS EN LA REVISIÓN (17 dic 2026)
   Cada prueba falla con el código de antes y pasa con el arreglo
   ============================================================ */

/** Presta a una persona de Limpieza (equipo 1) a Financiera (equipo 2), puesto 101 */
async function prestarAFinanciera(api, personaId, fecha) {
  const prestamo = await api.solicitarPrestamo({
    colaboradorId: personaId, fecha, equipoDestinoId: 2, puestoId: 101, horaInicio: "07:30", horaFin: "16:00", solicitadoPor: 3,
  });
  await api.responderPrestamo(prestamo.id, true, 2);
}

const descanso = (personaId, fecha) => ({ ...turno(personaId, fecha, null), tipo: "DESCANSO", horaInicio: null, horaFin: null });

test("1. aprobar una ausencia no borra el turno que la persona tiene prestado en otro equipo", async () => {
  const api = cargarApi();
  const dia = diaProximaSemana(0);
  const solicitud = await api.crearSolicitud(2, { tipo: "AUSENCIA", fecha: dia, tipoAusencia: "CALAMIDAD" });
  await prestarAFinanciera(api, 2, dia); // después de pedirla, a Beto lo prestan ese día

  await assert.rejects(api.responderSolicitud(solicitud.id, true, 2), /Financiera/);
  const financiera = await api.listarAsignaciones(2, dia, dia);
  assert.ok(financiera.some((a) => a.personaId === 2 && a.tipo === "TURNO")); // su turno sigue ahí

  // Y si ya estaba prestado, ni siquiera se puede pedir
  await assert.rejects(
    api.crearSolicitud(2, { tipo: "AUSENCIA", fecha: dia, tipoAusencia: "CALAMIDAD" }),
    /otro equipo/
  );
});

test("2. un intercambio no se aprueba si uno de los días pasó a otro equipo mientras esperaba", async () => {
  const api = cargarApi();
  const dia = diaProximaSemana(3);
  await api.guardarAsignacion(turno(1, dia, 3));
  await api.guardarAsignacion(descanso(2, dia));
  const solicitud = await api.crearSolicitud(1, { tipo: "INTERCAMBIO", fecha: dia, companeroId: 2, fechaCompanero: dia });
  await api.responderIntercambio(solicitud.id, 2, true);

  await api.eliminarAsignacion(2, dia, 1);
  await prestarAFinanciera(api, 2, dia); // a Beto lo prestan antes de que el líder responda

  await assert.rejects(api.responderSolicitud(solicitud.id, true, 2), /préstamo/);
  const financiera = await api.listarAsignaciones(2, dia, dia);
  assert.ok(!financiera.some((a) => a.personaId === 1)); // Ana NO terminó en Financiera
});

test("3. el correo de un líder nuevo no puede ser el de un colaborador (ni tener mal formato)", async () => {
  const api = cargarApi();
  await assert.rejects(
    api.crearEquipo({ nombre: "Nuevo", liderNombre: "X", liderCorreo: "ana@demo.test" }),
    /ya lo usa otra persona/
  );
  await assert.rejects(api.crearEquipo({ nombre: "Nuevo", liderNombre: "X", liderCorreo: "sin-arroba" }), /formato/);
  const ana = await api.iniciarSesion("ana@demo.test", "x");
  assert.equal(ana.rol, "COLABORADOR");
});

test("4. no se traslada a alguien con turnos pendientes; sus solicitudes abiertas se cancelan", async () => {
  const api = cargarApi();
  const dia = diaProximaSemana(2);
  await api.guardarAsignacion(turno(1, dia, 3));
  await assert.rejects(api.trasladarColaborador(1, 2), /quitarlos del calendario primero/);

  await api.eliminarAsignacion(1, dia, 1);
  const solicitud = await api.crearSolicitud(1, { tipo: "AUSENCIA", fecha: dia, tipoAusencia: "LICENCIA" });
  await api.trasladarColaborador(1, 2);
  const [despues] = (await api.listarSolicitudes(1)).filter((s) => s.id === solicitud.id);
  assert.equal(despues.estado, "CANCELADA");
});

test("5. un préstamo se revisa al pedirlo: horario válido, dentro de Comfama y de hoy en adelante", async () => {
  const api = cargarApi();
  const pedir = (cambios) => api.solicitarPrestamo({
    colaboradorId: 1, fecha: diaProximaSemana(1), equipoDestinoId: 2, puestoId: 101,
    horaInicio: "07:30", horaFin: "16:00", solicitadoPor: 3, ...cambios,
  });
  await assert.rejects(pedir({ horaInicio: "20:00", horaFin: "05:00" }), /hora de fin debe ser después/);
  await assert.rejects(pedir({ horaInicio: "05:00", horaFin: "13:30" }), /Comfama abre/);
  await assert.rejects(pedir({ fecha: "2020-01-01" }), /de hoy en adelante/);
  await pedir({}); // el normal sí pasa
});

test("6. una semana publicada que se vacía se puede volver a publicar (el equipo deja de ver lo viejo)", async () => {
  const api = cargarApi();
  const lunes = diaProximaSemana(0);
  await assert.rejects(api.publicarSemana(1, lunes, 2), /vacía/); // nunca publicada y vacía: no

  await api.guardarAsignacion(turno(1, lunes, 3));
  await api.publicarSemana(1, lunes, 2);
  await api.eliminarAsignacion(1, lunes, 1);
  await api.publicarSemana(1, lunes, 2);

  const horario = await api.miHorario(1, lunes);
  assert.equal(horario.dias[0].asignacion, null);
});

test("7. cambiar solo el nombre de quien vino de apoyo cuenta como cambio sin publicar", () => {
  const contexto = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", "publicar.js"), "utf8"), contexto);
  const mismaAsignacion = vm.runInContext("mismaAsignacion", contexto);
  const base = { tipo: "TURNO", puestoId: 3, horaInicio: "06:00", horaFin: "14:30" };
  assert.equal(mismaAsignacion({ ...base, nombreApoyo: "Pedro" }, { ...base, nombreApoyo: "Juan" }), false);
  assert.equal(mismaAsignacion({ ...base, nombreApoyo: "Pedro" }, { ...base, nombreApoyo: "Pedro" }), true);
});

/* ============================================================
   FASE 2: LA API NO CONFÍA EN EL FORMULARIO
   Reglas que el backend tendrá que cumplir igual
   ============================================================ */

test("guardarAsignacion revisa el puesto: tiene que existir y ser del equipo", async () => {
  const api = cargarApi();
  const dia = diaProximaSemana(0);
  await assert.rejects(api.guardarAsignacion(turno(2, dia, 101)), /puesto de este equipo/); // 101 es de Financiera
  await assert.rejects(api.guardarAsignacion(turno(2, dia, 99999)), /puesto de este equipo/);
});

test("guardarAsignacion revisa las restricciones de la persona", async () => {
  const api = cargarApi();
  await assert.rejects(api.guardarAsignacion(turno(1, diaProximaSemana(0), 24)), /Ana Prueba tiene restricción para Hidrolavado/);
  await assert.rejects(api.guardarAsignacion(turno(2, diaProximaSemana(0), 26)), /restricción para Líder/); // puesto fijo de Caro
});

test("guardarAsignacion revisa el horario: válido y dentro del horario de Comfama", async () => {
  const api = cargarApi();
  const dia = diaProximaSemana(0);
  await assert.rejects(api.guardarAsignacion({ ...turno(2, dia, 3), horaInicio: "05:00", horaFin: "13:30" }), /Comfama abre/);
  await assert.rejects(api.guardarAsignacion({ ...turno(2, dia, 3), horaInicio: "13:00", horaFin: "21:30" }), /Comfama cierra/);
  await assert.rejects(api.guardarAsignacion({ ...turno(2, dia, 3), horaInicio: "14:00", horaFin: "08:00" }), /después de la hora de inicio/);
  await assert.rejects(api.guardarAsignacion({ ...turno(2, dia, 3), horaInicio: "6am", horaFin: "14:30" }), /no es válido/);
});

test("guardarAsignacion revisa el tipo de día, el tipo de ausencia y la fecha", async () => {
  const api = cargarApi();
  const dia = diaProximaSemana(0);
  await assert.rejects(api.guardarAsignacion({ ...turno(2, dia, 3), tipo: "VACACIONES" }), /turno, descanso o ausencia/);
  await assert.rejects(
    api.guardarAsignacion({ ...turno(2, dia, null), tipo: "AUSENCIA", tipoAusencia: "INVENTADA", horaInicio: null, horaFin: null }),
    /tipo de ausencia/
  );
  await assert.rejects(api.guardarAsignacion(turno(2, "17/12/2026", 3)), /fecha no es válida/);
});

test("guardarAsignacion guarda solo los campos conocidos (un descanso queda sin puesto ni horas)", async () => {
  const api = cargarApi();
  const guardada = await api.guardarAsignacion({ ...turno(2, diaProximaSemana(0), 3), tipo: "DESCANSO", campoRaro: "x" });
  assert.equal(guardada.puestoId, null);
  assert.equal(guardada.horaInicio, null);
  assert.equal(guardada.campoRaro, undefined);
});

test("guardarAsignaciones guarda todo o nada: si una falla, la semana no queda a medias", async () => {
  const api = cargarApi();
  const lote = [
    turno(2, diaProximaSemana(0), 3),
    turno(2, diaProximaSemana(1), 4),
    turno(1, diaProximaSemana(2), 24), // Ana no puede Hidrolavado: falla
    turno(2, diaProximaSemana(3), 5),
  ];
  await assert.rejects(api.guardarAsignaciones(lote), /No se guardó nada. Falló la asignación 3 de 4/);
  const semana = await api.listarAsignaciones(1, diaProximaSemana(0), diaProximaSemana(6));
  assert.equal(semana.length, 0);

  // Y en orden: las horas se van sumando entre las del mismo lote (6 turnos de 8 h = 48 h > 42)
  const muchos = [0, 1, 2, 3, 4, 5].map((i) => turno(2, diaProximaSemana(i), 3));
  await assert.rejects(api.guardarAsignaciones(muchos), /asignación 6 de 6.*48 horas/);
  assert.equal((await api.listarAsignaciones(1, diaProximaSemana(0), diaProximaSemana(6))).length, 0);

  const bien = await api.guardarAsignaciones(lote.filter((_, i) => i !== 2));
  assert.equal(bien.length, 3);
});

test("no se pide prestado a alguien que ya tiene algo ese día", async () => {
  const api = cargarApi();
  const dia = diaProximaSemana(1);
  await api.guardarAsignacion(turno(1, dia, 3));
  await assert.rejects(
    api.solicitarPrestamo({ colaboradorId: 1, fecha: dia, equipoDestinoId: 2, puestoId: 101, horaInicio: "07:30", horaFin: "16:00", solicitadoPor: 3 }),
    /ya tiene algo programado/
  );
});

test("al crear un equipo, el equipo del que se copian los puestos tiene que existir", async () => {
  const api = cargarApi();
  await assert.rejects(
    api.crearEquipo({ nombre: "Nuevo", liderNombre: "X", liderCorreo: "nuevo@demo.test", copiarPuestosDe: 777 }),
    /copiar los puestos/
  );
  const equipo = await api.crearEquipo({ nombre: "Nuevo", liderNombre: "X", liderCorreo: "nuevo@demo.test", copiarPuestosDe: 1 });
  assert.ok((await api.listarPuestos(equipo.id)).length > 0);
});
