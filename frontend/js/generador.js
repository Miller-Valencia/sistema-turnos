/**
 * Generador de la semana siguiente.
 *
 * Toma la programación de una semana (la "base") y arma un BORRADOR de la siguiente:
 *   1. Los descansos se corren 2 días (lun-mar -> mié-jue). De los 5 días de trabajo,
 *      2 son de 9 h y 3 de 8 h (42 h a la semana).
 *   2. Las jornadas rotan en ciclo: AM -> Día -> PM -> AM.
 *   3. Cada puesto tiene un TITULAR toda la semana (distinto al de la semana pasada).
 *      Quienes no son titulares quedan de APOYO y cubren los días en que el titular descansa.
 *      El apoyo rota: quien fue apoyo una semana tiene prioridad para ser titular la siguiente.
 *   Todo respetando las restricciones de cada persona.
 *
 * Solo calcula: no guarda nada ni toca la pantalla. Eso lo hace app.js.
 */

/** Siguiente jornada del ciclo */
const CICLO_JORNADAS = Object.freeze({ AM: "DIA", DIA: "PM", PM: "AM" });

/** Días que se corren los descansos de una semana a la siguiente */
const CORRIMIENTO_DESCANSOS = 2;

/**
 * ¿Esta persona puede cubrir este puesto? Solo cuentan sus restricciones:
 * cualquier puesto se puede hacer en cualquier horario (p. ej. "Tutucán PM" de 9:30 a 18:30).
 */
function puedeHacer(persona, puesto) {
  // Puesto fijo (Líder, Aprendiz): solo quien lo tenga en sus puestosPermitidos
  if (puesto.fijo && !persona.puestosPermitidos?.includes(puesto.id)) return false;
  if (persona.puestosPermitidos && !persona.puestosPermitidos.includes(puesto.id)) return false;
  if (persona.puestosNoPermitidos && persona.puestosNoPermitidos.includes(puesto.id)) return false;
  return true;
}

/**
 * Los puestos que hay que cubrir todos los días.
 * Los fijos no: si su persona descansa, nadie la reemplaza.
 */
function puestosACubrir(puestos) {
  return puestos.filter((puesto) => !puesto.fijo);
}

/** El horario que más se repite en una lista (o null si está vacía) */
function horarioMasUsado(lista) {
  const conteo = new Map(); // "06:00-14:30" -> { horario, veces }
  for (const horario of lista) {
    const clave = `${horario.horaInicio}-${horario.horaFin}`;
    const actual = conteo.get(clave) ?? { horario, veces: 0 };
    actual.veces++;
    conteo.set(clave, actual);
  }
  const ordenados = [...conteo.values()].sort((a, b) => b.veces - a.veces);
  return ordenados.length ? ordenados[0].horario : null;
}

/**
 * Alarga o acorta un horario en "diferencia" horas (p. ej. de 8 h a 9 h: +1).
 * Al alargar, corre la hora de fin hasta el cierre y, si no alcanza, adelanta la de inicio
 * solo lo que falte. Al acortar, adelanta la hora de fin.
 * Devuelve null si no se puede sin salirse del horario de Comfama o de su jornada.
 * Ejemplos: ("06:00"-"14:30", +1) -> "06:00"-"15:30"
 *           ("12:00"-"20:30", +1) -> "11:30"-"21:00"  (30 min al final y 30 al inicio)
 */
function cambiarDuracion(horario, diferencia) {
  const minutos = diferencia * 60;
  const finAntes = aMinutos(horario.horaFin);
  const fin = Math.min(finAntes + minutos, aMinutos(CONFIG.HORA_CIERRE));
  const inicio = aMinutos(horario.horaInicio) - (minutos - (fin - finAntes)); // lo que no cupo al final
  const nuevo = { horaInicio: aHora(inicio), horaFin: aHora(fin) };
  const sigueIgual = obtenerJornada(nuevo.horaInicio) === obtenerJornada(horario.horaInicio);
  return sigueIgual && !fueraDeHorario(nuevo.horaInicio, nuevo.horaFin) ? nuevo : null;
}

/**
 * Completa un par { 8: horario, 9: horario }: si falta uno, lo saca del otro (+/- 1 hora).
 * Si faltan los dos, quedan en null.
 */
function completarDuraciones(normal, largo) {
  const { HORAS_DIA_NORMAL: NORMAL, HORAS_DIA_LARGO: LARGO } = CONFIG;
  return {
    [NORMAL]: normal ?? (largo && cambiarDuracion(largo, NORMAL - LARGO)),
    [LARGO]: largo ?? (normal && cambiarDuracion(normal, LARGO - NORMAL)),
  };
}

/**
 * Lee los horarios que la líder usó en la semana base, para repetirlos en la siguiente.
 * Devuelve:
 *   porPuesto:  Map "puestoId|jornada" -> { 8: horario, 9: horario }  (si el puesto tuvo uno propio)
 *   porJornada: { AM: { 8, 9 }, DIA: { 8, 9 }, PM: { 8, 9 } }  (el más usado en cada jornada)
 * Si una jornada no tuvo ningún turno, usa el horario general de config.js.
 */
function horariosDeLaSemana(base) {
  const { HORAS_DIA_NORMAL: NORMAL, HORAS_DIA_LARGO: LARGO } = CONFIG;
  const grupos = new Map(); // "clave|horas" -> [horarios]
  const agregar = (clave, horario) => {
    if (!grupos.has(clave)) grupos.set(clave, []);
    grupos.get(clave).push(horario);
  };

  for (const turno of base) {
    if (turno.tipo !== TIPOS_DIA.TURNO) continue;
    const horas = calcularHoras(turno.horaInicio, turno.horaFin);
    if (horas !== NORMAL && horas !== LARGO) continue; // turnos que no cumplen la regla no se copian
    const jornada = obtenerJornada(turno.horaInicio);
    const horario = { horaInicio: turno.horaInicio, horaFin: turno.horaFin };
    agregar(`${turno.puestoId}|${jornada}|${horas}`, horario);
    agregar(`${jornada}|${horas}`, horario);
  }
  const masUsado = (clave) => horarioMasUsado(grupos.get(clave) ?? []);

  const porJornada = {};
  for (const jornada of Object.keys(JORNADAS)) {
    const delaSemana = completarDuraciones(masUsado(`${jornada}|${NORMAL}`), masUsado(`${jornada}|${LARGO}`));
    porJornada[jornada] = {
      [NORMAL]: delaSemana[NORMAL] ?? CONFIG.HORARIOS_JORNADA[jornada][NORMAL],
      [LARGO]: delaSemana[LARGO] ?? CONFIG.HORARIOS_JORNADA[jornada][LARGO],
    };
  }

  // Horario propio de un puesto: solo si es distinto al común de su jornada
  const porPuesto = new Map();
  for (const clave of grupos.keys()) {
    const [puestoId, jornada] = clave.split("|");
    if (clave.split("|").length !== 3 || porPuesto.has(`${puestoId}|${jornada}`)) continue;
    const propio = completarDuraciones(masUsado(`${puestoId}|${jornada}|${NORMAL}`), masUsado(`${puestoId}|${jornada}|${LARGO}`));
    const comun = porJornada[jornada];
    const esDistinto = [NORMAL, LARGO].some(
      (h) => propio[h] && (propio[h].horaInicio !== comun[h].horaInicio || propio[h].horaFin !== comun[h].horaFin)
    );
    if (esDistinto) porPuesto.set(`${puestoId}|${jornada}`, propio);
  }

  return { porPuesto, porJornada };
}

/**
 * Horario de un turno generado, según la jornada y las horas de trabajo (8 o 9):
 * el propio del puesto en la semana anterior o, si no tenía, el más usado en esa jornada.
 */
function elegirHorario(jornada, puestoId, horas, horarios) {
  return horarios.porPuesto.get(`${puestoId}|${jornada}`)?.[horas] ?? horarios.porJornada[jornada][horas];
}

/**
 * Los días largos (de 9 h) de una persona: el 2.º y el 4.º día que trabaja,
 * para que no queden dos días largos seguidos.
 * Ejemplo: descansa lun-mar -> trabaja mié jue vie sáb dom -> largos: jue y sáb.
 */
function elegirDiasLargos(descansos) {
  const diasDeTrabajo = [0, 1, 2, 3, 4, 5, 6].filter((dia) => !descansos.has(dia));
  const enPosicionPar = diasDeTrabajo.filter((_, posicion) => posicion % 2 === 1); // 2.º, 4.º, 6.º...
  return new Set(enPosicionPar.slice(0, CONFIG.DIAS_LARGOS_SEMANA));
}

/** Jornadas posibles: todas, si la persona tiene al menos un puesto permitido */
function jornadasPosibles(persona, puestos) {
  return puestos.some((puesto) => puedeHacer(persona, puesto)) ? Object.keys(JORNADAS) : [];
}

/** La jornada que más se repite en una lista de turnos (o null si no hay turnos) */
function jornadaPrincipal(turnos) {
  const conteo = {};
  for (const turno of turnos) {
    const jornada = obtenerJornada(turno.horaInicio);
    conteo[jornada] = (conteo[jornada] ?? 0) + 1;
  }
  const ordenadas = Object.entries(conteo).sort((a, b) => b[1] - a[1]);
  return ordenadas.length ? ordenadas[0][0] : null;
}

/**
 * PASO 1: para cada persona decide qué días descansa y en qué jornada trabaja.
 * Devuelve un Map personaId -> { persona, jornada, descansos: Set de índices 0-6,
 *   diasLargos: Set de índices 0-6 (días de 9 h), puestosAnteriores: Set }
 */
function planearPersonas({ personal, puestos, porPersonaBase, avisos }) {
  const planes = new Map();
  const conteoJornadas = { AM: 0, DIA: 0, PM: 0 };

  for (const persona of personal) {
    const base = porPersonaBase.get(persona.id) ?? [];
    const turnos = base.filter((a) => a.tipo === TIPOS_DIA.TURNO);
    const posibles = jornadasPosibles(persona, puestos);

    // Descansos: los de la semana base, corridos 2 días (el % 7 hace que domingo + 2 = martes)
    const descansos = new Set(
      base.filter((a) => a.tipo === TIPOS_DIA.DESCANSO).map((a) => (a.indiceDia + CORRIMIENTO_DESCANSOS) % 7)
    );

    // Jornada: la siguiente del ciclo; si no puede hacerla (por restricciones), la que siga
    let jornada = jornadaPrincipal(turnos);
    if (jornada) {
      for (let paso = 0; paso < 3; paso++) {
        jornada = CICLO_JORNADAS[jornada];
        if (posibles.includes(jornada)) break;
      }
    }

    planes.set(persona.id, {
      persona,
      jornada, // puede quedar null: se decide abajo
      descansos,
      puestosAnteriores: new Set(turnos.map((t) => t.puestoId)),
    });
    if (jornada) conteoJornadas[jornada]++;
  }

  // Quien no tuvo turnos en la semana base: a la jornada posible con menos gente
  for (const plan of planes.values()) {
    if (plan.jornada) continue;
    const posibles = jornadasPosibles(plan.persona, puestos);
    if (posibles.length === 0) {
      avisos.push({ nivel: "error", texto: `${plan.persona.nombre}: sus restricciones no le permiten ningún puesto.` });
      continue;
    }
    plan.jornada = posibles.sort((a, b) => conteoJornadas[a] - conteoJornadas[b])[0];
    conteoJornadas[plan.jornada]++;
    avisos.push({
      nivel: "info",
      texto: `${plan.persona.nombre} no tuvo turnos la semana anterior: se le asignó jornada ${JORNADAS[plan.jornada]}.`,
    });
  }

  // Quien tiene menos de 2 descansos: se completan en los días con menos gente descansando
  const descansosPorDia = Array(7).fill(0);
  for (const plan of planes.values()) for (const dia of plan.descansos) descansosPorDia[dia]++;

  for (const plan of planes.values()) {
    if (plan.descansos.size >= CONFIG.DIAS_DESCANSO_SEMANA) continue;
    const faltaban = CONFIG.DIAS_DESCANSO_SEMANA - plan.descansos.size;
    while (plan.descansos.size < CONFIG.DIAS_DESCANSO_SEMANA) {
      const libres = [0, 1, 2, 3, 4, 5, 6].filter((dia) => !plan.descansos.has(dia));
      const dia = libres.sort((a, b) => descansosPorDia[a] - descansosPorDia[b])[0];
      plan.descansos.add(dia);
      descansosPorDia[dia]++;
    }
    avisos.push({
      nivel: "info",
      texto: `${plan.persona.nombre} tenía ${CONFIG.DIAS_DESCANSO_SEMANA - faltaban} descanso(s) la semana anterior: se completaron ${CONFIG.DIAS_DESCANSO_SEMANA}.`,
    });
  }

  // Con los descansos ya definidos, se eligen los 2 días de 9 h de cada persona
  for (const plan of planes.values()) plan.diasLargos = elegirDiasLargos(plan.descansos);

  return planes;
}

/**
 * Empareja puestos con personas (máximo una persona por puesto y un puesto por persona).
 *
 * Cada puesto busca a alguien libre en su lista de candidatos; si todos están ocupados,
 * intenta mover a uno de ellos a otro puesto que también pueda hacer.
 * Así se cubre la mayor cantidad de puestos posible.
 *
 * @param preferencia (plan, puesto) -> número: más bajo = mejor candidato para ese puesto
 * @returns Map personaId -> puestoId
 */
function emparejar({ puestos, personas, preferencia }) {
  // Candidatos de cada puesto, en orden de preferencia
  const candidatos = new Map();
  for (const puesto of puestos) {
    const lista = personas.filter((plan) => puedeHacer(plan.persona, puesto));
    candidatos.set(puesto.id, lista.sort((a, b) => preferencia(a, puesto) - preferencia(b, puesto)));
  }

  const puestoDe = new Map(); // personaId -> puestoId

  function intentarCubrir(puestoId, visitados) {
    for (const plan of candidatos.get(puestoId)) {
      const id = plan.persona.id;
      if (visitados.has(id)) continue;
      visitados.add(id);
      // Libre, o se le puede pasar su puesto actual a otra persona
      if (!puestoDe.has(id) || intentarCubrir(puestoDe.get(id), visitados)) {
        puestoDe.set(id, puestoId);
        return true;
      }
    }
    return false;
  }

  // Primero los puestos con menos candidatos (los más difíciles de cubrir)
  const ordenados = [...puestos].sort((a, b) => candidatos.get(a.id).length - candidatos.get(b.id).length);
  for (const puesto of ordenados) intentarCubrir(puesto.id, new Set());

  return puestoDe;
}

/** ¿Fue titular la semana anterior? (estuvo en un solo puesto todos los días que trabajó) */
function fueTitular(plan) {
  return plan.puestosAnteriores.size === 1;
}

/**
 * PASO 2a: elige un TITULAR para cada puesto, para toda la semana.
 * Quien no queda de titular, queda de APOYO (cubre los días en que los titulares descansan).
 *
 * Preferencias, en orden:
 *   1. Quien fue de apoyo la semana pasada pasa a titular (así el apoyo rota entre todos).
 *   2. Un puesto distinto al de la semana pasada (así rotan los puestos).
 *
 * Devuelve un Map personaId -> puestoId (solo los titulares)
 */
function elegirTitulares({ planes, puestos }) {
  const personas = [...planes.values()].filter((plan) => plan.jornada);
  return emparejar({
    puestos,
    personas,
    preferencia: (plan, puesto) => (fueTitular(plan) ? 2 : 0) + (plan.puestosAnteriores.has(puesto.id) ? 1 : 0),
  });
}

/**
 * PASO 2b: cubre los HUECOS de un día (puestos cuyo titular descansa) con gente de apoyo.
 * Preferencias: el mismo hueco que cubrió ayer, y si no, un puesto que no tuvo la semana pasada.
 *
 * Devuelve un Map personaId -> puestoId
 */
function cubrirHuecos({ huecos, apoyos, puestoDeAyer }) {
  return emparejar({
    puestos: huecos,
    personas: apoyos,
    preferencia: (plan, puesto) => {
      if (puestoDeAyer.get(plan.persona.id) === puesto.id) return 0; // sigue en el hueco de ayer
      if (!plan.puestosAnteriores.has(puesto.id)) return 1; // puesto nuevo para la persona
      return 2; // repetiría el de la semana anterior
    },
  });
}

/**
 * Quien trabaja pero quedó sin puesto (hay más gente que puestos) va de apoyo:
 * a su puesto de ayer, o al puesto posible con menos gente ese día.
 */
function asignarApoyo({ plan, puestos, puestoDe, puestoDeAyer }) {
  const posibles = puestos.filter((puesto) => puedeHacer(plan.persona, puesto));
  if (posibles.length === 0) return null;

  const ayer = puestoDeAyer.get(plan.persona.id);
  if (posibles.some((puesto) => puesto.id === ayer)) return ayer;

  const gentePorPuesto = (puestoId) => [...puestoDe.values()].filter((id) => id === puestoId).length;
  return posibles.sort((a, b) => gentePorPuesto(a.id) - gentePorPuesto(b.id))[0].id;
}

/**
 * Genera el borrador de la semana siguiente.
 *
 * @param base       asignaciones de la semana base (array)
 * @param diasBase   las 7 fechas (Date) de la semana base
 * @param diasNuevos las 7 fechas (Date) de la semana a generar
 * @param existentes asignaciones que YA hay en la semana nueva: se respetan tal cual
 * @param personal   el personal del equipo
 * @param puestos    los puestos del equipo
 * Los horarios salen de la semana base (los que usó la líder), ver horariosDeLaSemana.
 * @returns { asignaciones: nuevas para guardar, avisos: [{ nivel, texto }],
 *            horarios: { AM: { 8, 9 }, DIA: { 8, 9 }, PM: { 8, 9 } } los horarios usados por jornada }
 */
function generarSemana({
  base,
  diasBase,
  diasNuevos,
  existentes = [],
  personal,
  puestos,
}) {
  const avisos = [];
  const fechasBase = diasBase.map(aFechaISO);
  const fechasNuevas = diasNuevos.map(aFechaISO);

  // Agrupa la semana base por persona, y le pone a cada asignación su día (0 = lunes)
  const porPersonaBase = new Map();
  for (const asignacion of base) {
    const indiceDia = fechasBase.indexOf(asignacion.fecha);
    if (indiceDia === -1) continue;
    if (!porPersonaBase.has(asignacion.personaId)) porPersonaBase.set(asignacion.personaId, []);
    porPersonaBase.get(asignacion.personaId).push({ ...asignacion, indiceDia });
  }

  // Lo que ya existe en la semana nueva no se toca
  const fijas = new Map(existentes.map((a) => [claveAsignacion(a.personaId, a.fecha), a]));

  const planes = planearPersonas({ personal, puestos, porPersonaBase, avisos });
  // Los horarios que la líder usó en la semana base
  const horarios = horariosDeLaSemana(base);
  // Un titular por puesto para toda la semana (los demás quedan de apoyo)
  const puestoTitular = elegirTitulares({ planes, puestos });
  const nuevas = [];
  let puestoDeAyer = new Map();

  for (let indiceDia = 0; indiceDia < 7; indiceDia++) {
    const fecha = fechasNuevas[indiceDia];
    const deHoy = new Map(); // personaId -> puestoId (para la continuidad de mañana)

    // Puestos que ya cubre alguien con una asignación existente
    const cubiertosFijos = new Set();
    for (const plan of planes.values()) {
      const fija = fijas.get(claveAsignacion(plan.persona.id, fecha));
      if (fija?.tipo === TIPOS_DIA.TURNO) {
        cubiertosFijos.add(fija.puestoId);
        deHoy.set(plan.persona.id, fija.puestoId);
      }
    }

    const trabajadores = [];
    for (const plan of planes.values()) {
      if (!plan.jornada) continue;
      if (fijas.has(claveAsignacion(plan.persona.id, fecha))) continue; // ya tiene algo ese día
      if (plan.descansos.has(indiceDia)) {
        nuevas.push({ personaId: plan.persona.id, fecha, tipo: TIPOS_DIA.DESCANSO, puestoId: null, horaInicio: null, horaFin: null });
      } else {
        trabajadores.push(plan);
      }
    }

    // Cada titular que trabaja hoy va a su puesto (si nadie lo cubre ya por una asignación existente)
    const puestoDe = new Map(); // personaId -> puestoId de hoy
    const apoyos = [];
    for (const plan of trabajadores) {
      const suPuesto = puestoTitular.get(plan.persona.id);
      if (suPuesto !== undefined && !cubiertosFijos.has(suPuesto)) {
        puestoDe.set(plan.persona.id, suPuesto);
      } else {
        apoyos.push(plan);
      }
    }

    // Huecos: puestos que hay que cubrir y hoy no tienen a nadie (su titular descansa)
    const ocupados = new Set([...cubiertosFijos, ...puestoDe.values()]);
    const huecos = puestosACubrir(puestos).filter((puesto) => !ocupados.has(puesto.id));
    for (const [personaId, puestoId] of cubrirHuecos({ huecos, apoyos, puestoDeAyer })) {
      puestoDe.set(personaId, puestoId);
    }

    for (const plan of trabajadores) {
      let puestoId = puestoDe.get(plan.persona.id);
      if (puestoId === undefined) {
        puestoId = asignarApoyo({ plan, puestos, puestoDe, puestoDeAyer });
        if (puestoId === null) continue; // ya se avisó en el paso 1
        puestoDe.set(plan.persona.id, puestoId);
      }
      const horas = plan.diasLargos.has(indiceDia) ? CONFIG.HORAS_DIA_LARGO : CONFIG.HORAS_DIA_NORMAL;
      const horario = elegirHorario(plan.jornada, puestoId, horas, horarios);
      nuevas.push({ personaId: plan.persona.id, fecha, tipo: TIPOS_DIA.TURNO, puestoId, ...horario });
      deHoy.set(plan.persona.id, puestoId);
    }

    puestoDeAyer = deHoy;
  }

  // PASO 3: revisar las reglas sobre la semana completa (nuevas + las que ya existían)
  avisos.push(...validarSemana({ asignaciones: [...existentes, ...nuevas], dias: diasNuevos, personal, puestos }));

  return { asignaciones: nuevas, avisos, horarios: horarios.porJornada };
}

/**
 * PASO 3: revisa las reglas de una semana. Sirve para el borrador y también
 * para una semana hecha a mano.
 * Devuelve una lista de avisos: [{ nivel: "error", regla, texto }]
 * regla: "descansos", "horas", "jornadas", "restricciones" o "cobertura" (para agruparlos en pantalla)
 */
function validarSemana({ asignaciones, dias, personal, puestos }) {
  const avisos = [];
  const fechas = dias.map(aFechaISO);

  for (const persona of personal) {
    const suyas = asignaciones.filter((a) => a.personaId === persona.id && fechas.includes(a.fecha));
    const turnos = suyas.filter((a) => a.tipo === TIPOS_DIA.TURNO);

    const descansos = suyas.filter((a) => a.tipo === TIPOS_DIA.DESCANSO).length;
    if (descansos < CONFIG.DIAS_DESCANSO_SEMANA) {
      avisos.push({ nivel: "error", regla: "descansos", texto: `${persona.nombre}: tiene ${descansos} descanso(s), deben ser ${CONFIG.DIAS_DESCANSO_SEMANA}.` });
    }

    const horas = turnos.reduce((total, t) => total + calcularHoras(t.horaInicio, t.horaFin), 0);
    if (horas > CONFIG.META_HORAS_SEMANA) {
      avisos.push({ nivel: "error", regla: "horas", texto: `${persona.nombre}: ${horas} h, pasa el máximo de ${CONFIG.META_HORAS_SEMANA} h.` });
    }

    // Jornadas: cada turno de 8 o 9 h; con 5 días, 2 de 9 h y 3 de 8 h
    const { HORAS_DIA_NORMAL: NORMAL, HORAS_DIA_LARGO: LARGO, DIAS_LARGOS_SEMANA: LARGOS } = CONFIG;
    const horasPorTurno = turnos.map((t) => calcularHoras(t.horaInicio, t.horaFin));
    for (const [indice, turno] of turnos.entries()) {
      if (horasPorTurno[indice] !== NORMAL && horasPorTurno[indice] !== LARGO) {
        const dia = formatearFechaLarga(new Date(`${turno.fecha}T00:00`));
        avisos.push({ nivel: "error", regla: "jornadas", texto: `${persona.nombre}: turno de ${horasPorTurno[indice]} h el ${dia}, debe ser de ${NORMAL} o ${LARGO} h.` });
      }
    }
    const largos = horasPorTurno.filter((h) => h === LARGO).length;
    const normales = horasPorTurno.filter((h) => h === NORMAL).length;
    const diasDeTrabajo = 7 - CONFIG.DIAS_DESCANSO_SEMANA;
    if (turnos.length === diasDeTrabajo && (largos !== LARGOS || normales !== diasDeTrabajo - LARGOS)) {
      avisos.push({
        nivel: "error",
        regla: "jornadas",
        texto: `${persona.nombre}: tiene ${largos} día(s) de ${LARGO} h y ${normales} de ${NORMAL} h; deben ser ${LARGOS} de ${LARGO} h y ${diasDeTrabajo - LARGOS} de ${NORMAL} h.`,
      });
    } else if (largos > LARGOS) {
      avisos.push({ nivel: "error", regla: "jornadas", texto: `${persona.nombre}: tiene ${largos} días de ${LARGO} h, máximo ${LARGOS}.` });
    }

    for (const turno of turnos) {
      const puesto = puestos.find((p) => p.id === turno.puestoId);
      if (puesto && !puedeHacer(persona, puesto)) {
        const dia = formatearFechaLarga(new Date(`${turno.fecha}T00:00`));
        avisos.push({ nivel: "error", regla: "restricciones", texto: `${persona.nombre}: no puede estar en ${puesto.nombre} (${dia}).` });
      }
    }
  }

  // Puestos sin cubrir, agrupados por día
  dias.forEach((fecha, indice) => {
    const fechaISO = fechas[indice];
    const cubiertos = new Set(
      asignaciones.filter((a) => a.fecha === fechaISO && a.tipo === TIPOS_DIA.TURNO).map((a) => a.puestoId)
    );
    const faltantes = puestosACubrir(puestos).filter((puesto) => !cubiertos.has(puesto.id));
    if (faltantes.length > 0) {
      avisos.push({
        nivel: "error",
        regla: "cobertura",
        texto: `${formatearFechaLarga(fecha)}: sin cubrir ${faltantes.map((p) => p.nombre).join(", ")}.`,
      });
    }
  });

  return avisos;
}
