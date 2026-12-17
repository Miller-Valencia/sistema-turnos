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
  // Limpieza pide a la persona 101 (Jardinería)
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
  await api.trasladarColaborador(102, 4); // pasa de Jardinería a Guardavidas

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
