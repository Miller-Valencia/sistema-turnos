/**
 * Pruebas del generador de la semana siguiente (js/generador.js).
 *
 * Correr desde la carpeta frontend:
 *   node --test pruebas/generador.test.js
 *
 * Usan personal INVENTADO: nunca cargan js/personal.js (datos reales).
 */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

/** Los archivos de la app que necesita el generador, en el mismo orden que en index.html */
const ARCHIVOS = ["config.js", "horas.js", "fechas.js", "data.js", "demo.js", "api.js", "generador.js"];

/**
 * Carga la app en un "navegador de mentira" (vm) con el personal que le pasemos.
 * Los archivos comparten variables como en el navegador, porque se cargan en el mismo contexto.
 */
function cargarApp(personal) {
  const contexto = vm.createContext({ console });
  vm.runInContext(`const PERSONAL = ${JSON.stringify(personal)};`, contexto);
  for (const archivo of ARCHIVOS) {
    const codigo = fs.readFileSync(path.join(__dirname, "..", "js", archivo), "utf8");
    vm.runInContext(codigo, contexto, { filename: archivo });
  }
  // Los puestos de Limpieza (equipo 1), que salen de demo.js
  vm.runInContext("var PUESTOS = crearDatosDemo().puestos.filter((p) => p.equipoId === 1);", contexto);
  // Las "const" de los archivos no quedan en el objeto global: se leen evaluando su nombre
  const leer = (nombre) => vm.runInContext(nombre, contexto);
  const nombres = [
    "generarSemana", "validarSemana", "obtenerDiasSemana", "aFechaISO",
    "obtenerJornada", "puestosACubrir", "CICLO_JORNADAS", "CONFIG", "PUESTOS",
    "fueraDeHorario", "calcularHoras", "duracionNoPermitida", "horariosDeLaSemana", "elegirHorario",
    "formatearHora", "formatearHorario", "jornadaDelNombre",
  ];
  return Object.fromEntries(nombres.map((nombre) => [nombre, leer(nombre)]));
}

/** Personal inventado: la 1 es Líder fija, la 2 Aprendiz fija y la 3 no puede Hidrolavado ni Trampa grasa */
function personalInventado(cantidad) {
  const personal = Array.from({ length: cantidad }, (_, i) => ({ id: i + 1, nombre: `Persona ${i + 1}` }));
  personal[0].puestosPermitidos = [26];
  personal[1].puestosPermitidos = [27];
  personal[2].puestosNoPermitidos = [24, 28];
  return personal;
}

const JORNADAS_BASE = ["AM", "DIA", "PM"];

/**
 * Semana base hecha "a mano": cada persona descansa 2 días seguidos (repartidos entre todos),
 * tiene una jornada (AM, Día o PM) y un puesto fijo toda la semana.
 * horariosBase: el turno de 8 h que "puso la líder" en cada jornada (por defecto, los de config.js).
 */
function armarSemanaBase(app, personal, dias, horariosBase) {
  const horarioDe = (jornada) => horariosBase?.[jornada] ?? app.CONFIG.HORARIOS_JORNADA[jornada][8];
  const fechas = dias.map(app.aFechaISO);
  const puestos = app.puestosACubrir(app.PUESTOS);
  const base = [];
  for (const persona of personal) {
    const i = persona.id;
    const descansos = [i % 7, (i + 1) % 7];
    const jornada = JORNADAS_BASE[i % 3];
    const puestoId = persona.puestosPermitidos ? persona.puestosPermitidos[0] : puestos[i % puestos.length].id;
    fechas.forEach((fecha, d) => {
      base.push(
        descansos.includes(d)
          ? { personaId: i, fecha, tipo: "DESCANSO", puestoId: null, horaInicio: null, horaFin: null }
          : { personaId: i, fecha, tipo: "TURNO", puestoId, ...horarioDe(jornada) }
      );
    });
  }
  return base;
}

/** Prepara todo y genera la semana siguiente */
function generar({ cantidad = 45, existentes = [], horariosBase } = {}) {
  const personal = personalInventado(cantidad);
  const app = cargarApp(personal);
  const diasBase = app.obtenerDiasSemana(new Date(2026, 10, 2)); // lunes 2 de noviembre de 2026
  const diasNuevos = app.obtenerDiasSemana(new Date(2026, 10, 9));
  const base = armarSemanaBase(app, personal, diasBase, horariosBase);
  const resultado = app.generarSemana({ base, diasBase, diasNuevos, existentes, personal, puestos: app.PUESTOS });
  return { app, personal, base, diasBase, diasNuevos, ...resultado };
}

/** Cuántos puestos distintos tiene una persona en una semana */
function puestosDistintos(asignaciones, personaId) {
  return new Set([...asignaciones].filter((a) => a.personaId === personaId && a.tipo === "TURNO").map((a) => a.puestoId)).size;
}

/** Índices (0 = lunes) de los días con descanso de una persona */
function diasDeDescanso(asignaciones, personaId, dias, app) {
  const fechas = dias.map(app.aFechaISO);
  // [...] copia el arreglo a Node: los arreglos creados dentro del vm usan otro "Array"
  // y assert.deepEqual los vería distintos aunque tengan lo mismo
  return [...asignaciones]
    .filter((a) => a.personaId === personaId && a.tipo === "DESCANSO")
    .map((a) => fechas.indexOf(a.fecha))
    .sort((a, b) => a - b);
}

test("con 45 personas cumple todas las reglas (0 avisos)", () => {
  const { avisos } = generar();
  assert.equal(avisos.length, 0, avisos.map((a) => a.texto).join("\n"));
});

test("los descansos se corren 2 días (lun-mar -> mié-jue)", () => {
  const { app, base, asignaciones, diasBase, diasNuevos } = generar();
  // La persona 7 descansa los días 0 y 1 (7 % 7 = 0, 8 % 7 = 1)
  assert.deepEqual(diasDeDescanso(base, 7, diasBase, app), [0, 1]);
  assert.deepEqual(diasDeDescanso(asignaciones, 7, diasNuevos, app), [2, 3]);
  // Al pasar del domingo se vuelve al lunes: la persona 5 descansaba sáb-dom (5 y 6) -> lun-mar (0 y 1)
  assert.deepEqual(diasDeDescanso(base, 5, diasBase, app), [5, 6]);
  assert.deepEqual(diasDeDescanso(asignaciones, 5, diasNuevos, app), [0, 1]);
});

test("las jornadas rotan en ciclo AM -> Día -> PM -> AM", () => {
  const { app, personal, asignaciones } = generar();
  for (const persona of personal) {
    const anterior = JORNADAS_BASE[persona.id % 3];
    const esperada = app.CICLO_JORNADAS[anterior];
    const nuevas = new Set(
      asignaciones
        .filter((a) => a.personaId === persona.id && a.tipo === "TURNO")
        .map((a) => app.obtenerJornada(a.horaInicio))
    );
    assert.deepEqual([...nuevas], [esperada], `Persona ${persona.id}: ${anterior} debía pasar a ${esperada}`);
  }
});

test("respeta las restricciones de cada persona", () => {
  const { asignaciones } = generar();
  const puestosDe = (id) => new Set(asignaciones.filter((a) => a.personaId === id && a.tipo === "TURNO").map((a) => a.puestoId));
  assert.ok(!puestosDe(3).has(24) && !puestosDe(3).has(28), "La persona 3 no puede Hidrolavado ni Trampa grasa");
});

test("Líder y Aprendiz son fijos: solo su persona, y si descansa no cuentan como sin cubrir", () => {
  const { app, personal, asignaciones, diasNuevos } = generar();
  const quienes = (puestoId) => [...new Set(asignaciones.filter((a) => a.puestoId === puestoId).map((a) => a.personaId))];
  assert.deepEqual(quienes(26), [1]);
  assert.deepEqual(quienes(27), [2]);
  // La Líder descansa 2 días y aun así no hay avisos de cobertura
  assert.equal(diasDeDescanso(asignaciones, 1, diasNuevos, app).length, 2);
  const cobertura = app.validarSemana({ asignaciones, dias: diasNuevos, personal, puestos: app.PUESTOS }).filter((a) => a.regla === "cobertura");
  assert.equal(cobertura.length, 0);
});

test("respeta lo que ya está anotado en la semana nueva (p. ej. una ausencia)", () => {
  const fechaAusencia = "2026-11-12"; // jueves de la semana nueva
  const ausencia = { personaId: 10, fecha: fechaAusencia, tipo: "AUSENCIA", puestoId: null, horaInicio: null, horaFin: null };
  const { asignaciones } = generar({ existentes: [ausencia] });
  const ese = asignaciones.filter((a) => a.personaId === 10 && a.fecha === fechaAusencia);
  assert.equal(ese.length, 0, "No debe generar nada encima de la ausencia");
});

test("usa los horarios que la líder puso en la semana anterior", () => {
  // La líder solo usó turnos de 8 h, con horarios distintos a los de config.js
  const horariosBase = {
    AM: { horaInicio: "06:30", horaFin: "15:00" },
    DIA: { horaInicio: "09:00", horaFin: "17:30" },
    PM: { horaInicio: "12:00", horaFin: "20:30" },
  };
  // Los de 9 h salen de esos: +1 hora al final; el PM no cabe (cierre 21:00), así que
  // corre 30 min al final y adelanta 30 min el inicio
  const esperados = {
    AM: { 8: horariosBase.AM, 9: { horaInicio: "06:30", horaFin: "16:00" } },
    DIA: { 8: horariosBase.DIA, 9: { horaInicio: "09:00", horaFin: "18:30" } },
    PM: { 8: horariosBase.PM, 9: { horaInicio: "11:30", horaFin: "21:00" } },
  };

  const { app, asignaciones, horarios } = generar({ horariosBase });
  assert.deepEqual(JSON.parse(JSON.stringify(horarios)), esperados);

  for (const turno of [...asignaciones].filter((a) => a.tipo === "TURNO")) {
    const esperado = esperados[app.obtenerJornada(turno.horaInicio)][app.calcularHoras(turno.horaInicio, turno.horaFin)];
    assert.equal(`${turno.horaInicio}-${turno.horaFin}`, `${esperado.horaInicio}-${esperado.horaFin}`);
  }
});

test("si un puesto tuvo horario propio, lo conserva; si una jornada no tuvo turnos, usa config.js", () => {
  const app = cargarApp(personalInventado(3));
  const turno = (puestoId, horaInicio, horaFin) => ({ tipo: "TURNO", puestoId, horaInicio, horaFin });
  const base = [
    turno(1, "08:00", "16:30"), // Día común
    turno(2, "08:00", "16:30"), // Día común
    turno(5, "09:30", "18:00"), // Casa de convenciones: Día, pero a las 9:30
  ];
  const horarios = app.horariosDeLaSemana(base);
  const texto = (h) => `${h.horaInicio}-${h.horaFin}`;

  assert.equal(texto(app.elegirHorario("DIA", 5, 8, horarios)), "09:30-18:00"); // el propio del puesto
  assert.equal(texto(app.elegirHorario("DIA", 5, 9, horarios)), "09:30-19:00"); // el propio, +1 h
  assert.equal(texto(app.elegirHorario("DIA", 1, 8, horarios)), "08:00-16:30"); // el común de Día
  // AM no tuvo ningún turno: respaldo de config.js
  assert.equal(texto(app.elegirHorario("AM", 5, 8, horarios)), texto(app.CONFIG.HORARIOS_JORNADA.AM[8]));
});

test("validarSemana detecta cada regla rota", () => {
  const personal = personalInventado(3);
  const app = cargarApp(personal);
  const dias = app.obtenerDiasSemana(new Date(2026, 10, 2));
  const fechas = dias.map(app.aFechaISO);
  const turno = (personaId, d, puestoId) => ({ personaId, fecha: fechas[d], tipo: "TURNO", puestoId, horaInicio: "06:00", horaFin: "15:00" });

  const asignaciones = [
    // Persona 3: 6 turnos de 8.5 h (ni 8 ni 9) = 51 h, 1 solo descanso y en Hidrolavado (restringido)
    ...[0, 1, 2, 3, 4, 5].map((d) => turno(3, d, 24)),
    { personaId: 3, fecha: fechas[6], tipo: "DESCANSO", puestoId: null, horaInicio: null, horaFin: null },
  ];
  const reglas = new Set(app.validarSemana({ asignaciones, dias, personal, puestos: app.PUESTOS }).map((a) => a.regla));
  for (const regla of ["descansos", "horas", "jornadas", "restricciones", "cobertura"]) {
    assert.ok(reglas.has(regla), `Debía avisar de "${regla}"`);
  }
});

test("cada persona cambia de puesto todos los días (nadie repite el puesto de ayer)", () => {
  const { app, personal, asignaciones, diasNuevos } = generar();
  const fechas = diasNuevos.map(app.aFechaISO);
  // Los puestos fijos (Líder, Aprendiz) no rotan: solo se revisa al resto
  for (const persona of personal.filter((p) => !p.puestosPermitidos)) {
    const turnoDe = (fecha) => [...asignaciones].find((a) => a.personaId === persona.id && a.fecha === fecha && a.tipo === "TURNO");
    for (let d = 1; d < 7; d++) {
      const [ayer, hoy] = [turnoDe(fechas[d - 1]), turnoDe(fechas[d])];
      if (ayer && hoy) {
        assert.notEqual(hoy.puestoId, ayer.puestoId, `Persona ${persona.id} repite el puesto ${hoy.puestoId} dos días seguidos`);
      }
    }
  }
});

test("cada persona pasa por varios puestos en la semana, también semana tras semana", () => {
  const { app, personal, asignaciones: semana1, diasNuevos: dias1 } = generar();
  const dias2 = app.obtenerDiasSemana(new Date(2026, 10, 16));
  const { asignaciones: semana2 } = app.generarSemana({ base: semana1, diasBase: dias1, diasNuevos: dias2, personal, puestos: app.PUESTOS });

  const rotan = personal.filter((p) => !p.puestosPermitidos);
  for (const semana of [semana1, semana2]) {
    const promedio = rotan.reduce((total, p) => total + puestosDistintos(semana, p.id), 0) / rotan.length;
    // 5 días de trabajo: lo ideal es 5 puestos distintos; se exige al menos 4 en promedio
    assert.ok(promedio >= 4, `En promedio cada persona hizo solo ${promedio.toFixed(1)} puestos distintos`);
  }
  // Los fijos siguen en su puesto todos los días que trabajan
  assert.equal(puestosDistintos(semana1, 1), 1);
  assert.equal(puestosDistintos(semana2, 2), 1);
});

test("todo queda dentro del horario de Comfama (6:00 a 21:00)", () => {
  const { app, asignaciones } = generar();

  // Los horarios generales: dentro del horario, con las horas que dicen, y en su jornada
  for (const [jornada, porHoras] of Object.entries(app.CONFIG.HORARIOS_JORNADA)) {
    for (const [horas, { horaInicio, horaFin }] of Object.entries(porHoras)) {
      const nombre = `${jornada} de ${horas} h`;
      assert.equal(app.fueraDeHorario(horaInicio, horaFin), null, `${nombre} se sale del horario`);
      assert.equal(app.calcularHoras(horaInicio, horaFin), Number(horas), `${nombre} no dura ${horas} h`);
      assert.equal(app.obtenerJornada(horaInicio), jornada, `${nombre} no empieza en su jornada`);
    }
  }

  // Todos los turnos generados
  for (const turno of [...asignaciones].filter((a) => a.tipo === "TURNO")) {
    assert.equal(app.fueraDeHorario(turno.horaInicio, turno.horaFin), null);
  }

  // Los bordes: justo en la apertura y el cierre está bien; un minuto antes o después, no
  assert.equal(app.fueraDeHorario("06:00", "21:00"), null);
  assert.match(app.fueraDeHorario("05:59", "14:00"), /abre/);
  assert.match(app.fueraDeHorario("13:00", "21:01"), /cierra/);
});

test("cada persona trabaja 2 días de 9 h y 3 de 8 h (42 h), sin dos días de 9 h seguidos", () => {
  const { app, personal, asignaciones, diasNuevos } = generar();
  const fechas = diasNuevos.map(app.aFechaISO);
  for (const persona of personal) {
    const turnos = [...asignaciones]
      .filter((a) => a.personaId === persona.id && a.tipo === "TURNO")
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
    const horas = turnos.map((t) => app.calcularHoras(t.horaInicio, t.horaFin));
    assert.deepEqual([...horas].sort(), [8, 8, 8, 9, 9], `Persona ${persona.id}: ${horas.join(", ")}`);
    assert.equal(horas.reduce((a, b) => a + b, 0), 42);

    // Los días de 9 h no van seguidos en el calendario
    const largos = turnos.filter((_, i) => horas[i] === 9).map((t) => fechas.indexOf(t.fecha));
    assert.notEqual(largos[1] - largos[0], 1, `Persona ${persona.id}: días de 9 h seguidos (${largos})`);
  }
});

test("los turnos deben ser de 8 o 9 h", () => {
  const app = cargarApp(personalInventado(3));
  assert.equal(app.duracionNoPermitida("06:00", "14:30"), null); // 8 h
  assert.equal(app.duracionNoPermitida("06:00", "15:30"), null); // 9 h
  assert.match(app.duracionNoPermitida("09:30", "18:30"), /8.5 h/); // 8,5 h
  assert.match(app.duracionNoPermitida("06:00", "12:30"), /6 h/); // 6 h
});

test("con poco personal avisa qué puestos quedan sin cubrir", () => {
  const { avisos } = generar({ cantidad: 20 });
  const cobertura = avisos.filter((a) => a.regla === "cobertura");
  assert.ok(cobertura.length > 0);
  assert.match(cobertura[0].texto, /sin cubrir/);
});

test("las horas se muestran en formato de 12 horas", () => {
  const { formatearHora, formatearHorario, fueraDeHorario } = cargarApp(personalInventado(3));
  const espacio = "\u00A0"; // el espacio que no se parte entre la hora y "a.m."/"p.m."
  assert.equal(formatearHora("06:00"), `6:00${espacio}a.m.`);
  assert.equal(formatearHora("11:30"), `11:30${espacio}a.m.`);
  assert.equal(formatearHora("12:00"), `12:00${espacio}p.m.`); // mediodía
  assert.equal(formatearHora("00:15"), `12:15${espacio}a.m.`); // medianoche
  assert.equal(formatearHora("21:00"), `9:00${espacio}p.m.`);
  assert.equal(formatearHorario("06:00", "14:30"), `6:00${espacio}a.m.–2:30${espacio}p.m.`);
  // Los mensajes de error también usan 12 horas
  assert.match(fueraDeHorario("06:00", "21:30"), /cierra a las 9:00.p\.m\..*9:30.p\.m\.$/);
});

test("los puestos con AM o PM en el nombre los cubre, cuando se puede, gente de esa jornada", () => {
  const { app, asignaciones } = generar();
  const { jornadaDelNombre } = app;
  assert.equal(jornadaDelNombre({ nombre: "Tutucán AM" }), "AM");
  assert.equal(jornadaDelNombre({ nombre: "Baño zona húmeda PM" }), "PM");
  assert.equal(jornadaDelNombre({ nombre: "CAT Principal" }), null);

  // Turnos en puestos "AM"/"PM": la gran mayoría deben ser de esa misma jornada
  const conJornada = [...asignaciones].filter((a) => a.tipo === "TURNO").map((a) => ({ a, puesto: app.PUESTOS.find((p) => p.id === a.puestoId) }))
    .filter(({ puesto }) => jornadaDelNombre(puesto));
  const coinciden = conJornada.filter(({ a, puesto }) => app.obtenerJornada(a.horaInicio) === jornadaDelNombre(puesto)).length;
  assert.ok(coinciden / conJornada.length >= 0.8, `Solo ${coinciden} de ${conJornada.length} turnos en puestos AM/PM son de esa jornada`);
});

test("si una jornada no tuvo turnos, usa los horarios DEL EQUIPO (no los de config.js)", () => {
  const app = cargarApp(personalInventado(3));
  // Horarios de un área cualquiera (p. ej. Guardavidas): AM entra a las 7:30, Día a las 9:30, PM a las 12:30
  const delEquipo = {
    AM: { 8: { horaInicio: "07:30", horaFin: "16:00" }, 9: { horaInicio: "07:00", horaFin: "16:30" } },
    DIA: { 8: { horaInicio: "09:30", horaFin: "18:00" }, 9: { horaInicio: "09:00", horaFin: "18:30" } },
    PM: { 8: { horaInicio: "12:30", horaFin: "21:00" }, 9: { horaInicio: "11:30", horaFin: "21:00" } },
  };
  // La semana solo tuvo turnos de PM: AM y Día salen de los horarios del equipo
  const base = [{ tipo: "TURNO", puestoId: 1, horaInicio: "12:00", horaFin: "20:30" }];
  const horarios = app.horariosDeLaSemana(base, delEquipo);
  const texto = (h) => `${h.horaInicio}-${h.horaFin}`;

  assert.equal(texto(app.elegirHorario("AM", 1, 8, horarios)), "07:30-16:00");
  assert.equal(texto(app.elegirHorario("DIA", 1, 9, horarios)), "09:00-18:30");
  assert.equal(texto(app.elegirHorario("PM", 1, 8, horarios)), "12:00-20:30"); // PM sí tuvo turnos: el de la semana
});

test("si un día de descanso ya tiene algo puesto a mano, el descanso se mueve a otro día libre", () => {
  // La persona 12 descansa lunes y martes en la semana nueva (sus descansos de la base, corridos 2 días).
  // El lunes ya tiene un turno de 10 h puesto a mano.
  const lunes = "2026-11-09";
  const turno = { personaId: 12, fecha: lunes, tipo: "TURNO", puestoId: 1, horaInicio: "06:00", horaFin: "16:30" };
  const { asignaciones, avisos } = generar({ existentes: [turno] });
  const suyas = [...asignaciones].filter((a) => a.personaId === 12);

  assert.equal(suyas.filter((a) => a.fecha === lunes).length, 0, "No debe generar nada encima del turno puesto a mano");
  assert.equal(suyas.filter((a) => a.tipo === "DESCANSO").length, 2, "Debe seguir teniendo 2 descansos");
  // 4 turnos generados + el puesto a mano = 5 días de trabajo
  assert.equal(suyas.filter((a) => a.tipo === "TURNO").length, 4);
  assert.ok([...avisos].some((a) => a.texto.includes("su descanso pasó")), "Debe avisar que el descanso se movió");
});
