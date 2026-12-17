/**
 * Único archivo que habla con los datos.
 * El resto de la app solo llama a "api.algo()" y no sabe de dónde salen.
 *
 * - Modo demo (CONFIG.API_URL vacío): los datos salen de demo.js y se guardan en el
 *   sessionStorage del navegador: duran mientras la pestaña esté abierta (aunque se recargue
 *   o se pase de ingreso.html a index.html) y se borran al cerrarla.
 * - Modo backend (paso 7): cada función hará fetch a Spring Boot. Al lado de cada una
 *   está el servicio que tendrá el backend (p. ej. "GET /equipos").
 *
 * OJO: en modo demo el front le dice a la api de qué equipo es (equipoId).
 * Con backend, el servidor lo sabrá por la sesión y no le creerá al front.
 */

/** Clave única de una asignación: una persona solo tiene una asignación por día */
function claveAsignacion(personaId, fecha) {
  return `${personaId}|${fecha}`;
}

/* ============================================================
   "BASE DE DATOS" DEL MODO DEMO
   ============================================================ */

/** Las tablas en memoria. Se crean (o se leen de la pestaña) la primera vez que se usan */
let baseDemo = null;

/** Nombre con el que se guardan los datos de prueba en el sessionStorage */
const CLAVE_DATOS_DEMO = "turnos.datosDemo";

function datos() {
  if (!baseDemo) baseDemo = leerBaseGuardada() ?? crearBaseNueva();
  return baseDemo;
}

/** Los datos de prueba desde cero (demo.js) */
function crearBaseNueva() {
  return {
    ...crearDatosDemo(), // equipos, usuarios, zonas, puestos, colaboradores (demo.js)
    asignaciones: new Map(), // claveAsignacion -> asignación
    prestamos: [],
    // Semanas publicadas: { equipoId, lunes, publicadaEn, publicadaPor, asignaciones (la copia que ve el equipo) }
    publicaciones: [],
    solicitudes: [], // lo que piden los trabajadores (cambios, intercambios, ausencias)
    siguienteId: 1000, // para los registros nuevos (equipos, préstamos...)
  };
}

/**
 * Lee los datos que se guardaron en esta pestaña (o null si no hay).
 * Un Map no se puede guardar como texto: se guarda como lista de pares y aquí se vuelve Map.
 */
function leerBaseGuardada() {
  try {
    const texto = sessionStorage.getItem(CLAVE_DATOS_DEMO);
    if (!texto) return null;
    const base = JSON.parse(texto);
    base.asignaciones = new Map(base.asignaciones);
    base.publicaciones ??= []; // datos guardados antes de que existiera "publicar"
    base.solicitudes ??= []; // ... o antes de las solicitudes
    return base;
  } catch {
    return null; // si el navegador no deja leer, se empieza de cero
  }
}

/** Guarda los datos en la pestaña. Se llama después de cada cambio (como un "guardar" de la base de datos) */
function guardarBase() {
  try {
    sessionStorage.setItem(
      CLAVE_DATOS_DEMO,
      JSON.stringify({ ...baseDemo, asignaciones: [...baseDemo.asignaciones] })
    );
  } catch {
    // si el navegador no deja guardar, los datos duran hasta recargar
  }
}

/** Copia de un objeto: así nadie de afuera cambia la "base de datos" por accidente */
const copiar = (objeto) => structuredClone(objeto);

/** Simula un error del servidor (el backend respondería 400, 403 o 404) */
function errorApi(mensaje) {
  throw new Error(mensaje);
}

/* (calcularSalida y calcularHoras están en horas.js: la api usa esas mismas.
   El cierre de Comfama se revisa aparte, con fueraDeHorario) */

/** ¿La persona sigue trabajando? (los datos viejos no traen el campo: cuentan como activos) */
function estaActivo(colaborador) {
  return colaborador.activo !== false;
}

/**
 * ¿Es el cupo de APOYO del equipo? No es una persona del personal: cada día viene alguien
 * distinto de una empresa tercera. Solo tiene turnos, no tiene límite de horas ni entra a la app.
 * El nombre de quien vino ese día se guarda en la asignación (nombreApoyo).
 */
function esApoyo(colaborador) {
  return colaborador?.apoyo === true;
}

/** Nombre de quien hizo una asignación: el de la persona o, si es el apoyo, el de quien vino ese día */
function nombreEnAsignacion(colaborador, asignacion) {
  if (!colaborador) return "—";
  if (esApoyo(colaborador)) return asignacion?.nombreApoyo ? `${asignacion.nombreApoyo} (apoyo)` : colaborador.nombre;
  return colaborador.nombre;
}

/** Ids del personal ACTUAL (y activo) de un equipo */
function miembrosDe(equipoId) {
  return new Set(datos().colaboradores.filter((c) => c.equipoId === equipoId && estaActivo(c)).map((c) => c.id));
}

/* ---------- Horarios de cada equipo ---------- */

/** Las horas de entrada del equipo (las de config.js si el equipo no tiene: datos guardados antes) */
function entradasDe(equipo) {
  return equipo.horarios ?? entradasDeConfig();
}

/**
 * Las horas de entrada con su salida ya calculada, como las usa la pantalla:
 * { AM: { 8: { horaInicio, horaFin }, 9: {...} }, DIA: {...}, PM: {...} }
 */
function horariosCompletos(entradas) {
  const completos = {};
  for (const jornada of Object.keys(JORNADAS)) {
    completos[jornada] = {};
    for (const horas of [CONFIG.HORAS_DIA_NORMAL, CONFIG.HORAS_DIA_LARGO]) {
      const horaInicio = entradas[jornada][horas];
      completos[jornada][horas] = { horaInicio, horaFin: calcularSalida(horaInicio, horas) };
    }
  }
  return completos;
}

/**
 * Revisa las horas de entrada que escribió el líder:
 * cada una dentro de su jornada (AM antes de las 8, Día de 8 a 11, PM desde las 11)
 * y con la salida antes del cierre de Comfama.
 */
function validarEntradas(entradas) {
  const limpias = {};
  for (const jornada of Object.keys(JORNADAS)) {
    limpias[jornada] = {};
    for (const horas of [CONFIG.HORAS_DIA_NORMAL, CONFIG.HORAS_DIA_LARGO]) {
      const entrada = entradas?.[jornada]?.[horas];
      const nombre = `${JORNADAS[jornada]} de ${horas} h`;
      if (!/^\d{2}:\d{2}$/.test(entrada ?? "")) errorApi(`Escribe la hora de entrada de ${nombre}.`);
      if (obtenerJornada(entrada) !== jornada) {
        errorApi(`${nombre}: una entrada a las ${formatearHora(entrada)} es de la jornada ${JORNADAS[obtenerJornada(entrada)]}.`);
      }
      const problema = fueraDeHorario(entrada, calcularSalida(entrada, horas));
      if (problema) errorApi(`${nombre}: ${problema}`);
      limpias[jornada][horas] = entrada;
    }
  }
  return limpias;
}

/* ---------- Validaciones (el backend hará las mismas) ---------- */

/**
 * ¿Esta persona puede cubrir este puesto? Solo cuentan sus restricciones:
 * cualquier puesto se puede hacer en cualquier horario (p. ej. "Tutucán PM" de 9:30 a 18:30).
 * La usan el generador, el formulario, el panel y la api (al aprobar un intercambio).
 */
function puedeHacer(persona, puesto) {
  // Puesto fijo (Líder, Aprendiz): solo quien lo tenga en sus puestosPermitidos
  if (puesto.fijo && !persona.puestosPermitidos?.includes(puesto.id)) return false;
  if (persona.puestosPermitidos && !persona.puestosPermitidos.includes(puesto.id)) return false;
  if (persona.puestosNoPermitidos && persona.puestosNoPermitidos.includes(puesto.id)) return false;
  return true;
}

/**
 * En un intercambio, ¿alguno de los dos quedaría en un puesto que no puede hacer?
 * Devuelve { persona, puesto } del primer problema, o null si los dos pueden.
 */
function problemaDeRestriccionEnIntercambio(solicitanteId, companeroId, dias) {
  const { colaboradores, puestos } = datos();
  for (const dia of dias) {
    // Cada uno recibe lo que tenía el otro: solo importan los turnos (los descansos no tienen puesto)
    for (const [recibeId, daId] of [[solicitanteId, companeroId], [companeroId, solicitanteId]]) {
      const recibe = asignacionReal(daId, dia);
      if (recibe?.tipo !== TIPOS_DIA.TURNO) continue;
      const persona = colaboradores.find((c) => c.id === recibeId);
      const puesto = puestos.find((p) => p.id === recibe.puestoId);
      if (persona && puesto && !puedeHacer(persona, puesto)) return { persona, puesto };
    }
  }
  return null;
}

const FORMATO_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** ¿Ese correo ya lo usa alguien? (usuarios o colaboradores; "exceptoId" es la persona que se está editando) */
function correoEnUso(correo, exceptoId) {
  const buscado = correo.toLowerCase();
  const { usuarios, colaboradores } = datos();
  return (
    usuarios.some((u) => u.correo.toLowerCase() === buscado) ||
    colaboradores.some((c) => c.id !== exceptoId && c.correo?.toLowerCase() === buscado)
  );
}

/**
 * Revisa los datos de una persona y devuelve una versión limpia.
 * El correo es opcional por ahora, pero sin él la persona no podrá entrar a ver su horario.
 */


function validarColaborador(
  equipoId,
  { nombre, correo, puestosPermitidos, puestosNoPermitidos, horasSemanales },
  exceptoId
) {
  const nombreLimpio = nombre?.trim().replace(/\s+/g, " ");

  if (!nombreLimpio) errorApi("Escribe el nombre completo.");

  const correoLimpio = correo?.trim() ?? "";

  if (correoLimpio && !FORMATO_CORREO.test(correoLimpio)) {
    errorApi("El correo no tiene un formato válido.");
  }

  if (correoLimpio && correoEnUso(correoLimpio, exceptoId)) {
    errorApi("Ese correo ya lo usa otra persona.");
  }

  const permitidos = puestosPermitidos ?? [];
  const noPermitidos = puestosNoPermitidos ?? [];

  if (permitidos.length > 0 && noPermitidos.length > 0) {
    errorApi(
      "Elige un solo tipo de restricción: los que NO puede o los que SOLO puede hacer."
    );
  }

  const delEquipo = new Set(
    datos().puestos
      .filter((p) => p.equipoId === equipoId)
      .map((p) => p.id)
  );

  if ([...permitidos, ...noPermitidos].some((id) => !delEquipo.has(id))) {
    errorApi("Hay un puesto que no es de este equipo.");
  }

  // Buscar al colaborador actual cuando se está editando.
  const colaboradorActual = exceptoId == null
    ? null
    : datos().colaboradores.find((c) => c.id === exceptoId);

  // Si no se envían horas, conservar las actuales.
  const horas = horasSemanales === undefined
    ? colaboradorActual?.horasSemanales ?? 42
    : Number(horasSemanales);

  const horasPermitidas = [16, 24, 32, 36, 42];

  if (!horasPermitidas.includes(horas)) {
    errorApi("Las horas semanales deben ser 16, 24, 32, 36 o 42.");
  }

  // Comprobar que la nueva jornada no afecte turnos ya programados.
  const horasActuales = colaboradorActual?.horasSemanales ?? 42;

  if (colaboradorActual && horas < horasActuales) {
    const hoy = aFechaISO(new Date());
    const semanasPendientes = new Set();

    // Identificar las semanas que todavía tienen turnos pendientes.
    for (const asignacion of datos().asignaciones.values()) {
      if (
        asignacion.personaId === exceptoId &&
        asignacion.tipo === TIPOS_DIA.TURNO &&
        asignacion.fecha >= hoy
      ) {
        const lunes = obtenerLunes(
          new Date(`${asignacion.fecha}T00:00`)
        );

        semanasPendientes.add(aFechaISO(lunes));
      }
    }

    // Comprobar el total semanal, incluyendo turnos anteriores
    // de la misma semana.
    for (const lunes of semanasPendientes) {
      const totalSemanal = horasDeLaSemana(exceptoId, lunes);

      if (totalSemanal > horas) {
        errorApi(
          `${nombreLimpio} tiene ${totalSemanal} horas programadas en una semana. No puedes reducir su jornada a ${horas} horas semanales.`
        );
      }
    }
  }

  const limpio = {
    nombre: nombreLimpio,
    correo: correoLimpio || null,
    horasSemanales: horas,
  };

  if (permitidos.length > 0) {
    limpio.puestosPermitidos = [...permitidos];
  }

  if (noPermitidos.length > 0) {
    limpio.puestosNoPermitidos = [...noPermitidos];
  }

  return limpio;
}


/** Nombre de zona: obligatorio y sin repetir dentro del equipo */
function validarNombreZona(equipoId, nombre, exceptoId) {
  const limpio = nombre?.trim().replace(/\s+/g, " ");
  if (!limpio) errorApi("Escribe el nombre de la zona.");
  const repetida = datos().zonas.some(
    (z) => z.equipoId === equipoId && z.id !== exceptoId && z.nombre.toLowerCase() === limpio.toLowerCase()
  );
  if (repetida) errorApi(`Ya hay una zona llamada "${limpio}".`);
  return limpio;
}

/** Datos de un puesto: nombre sin repetir en el equipo, una zona del equipo y actividades sin líneas vacías */
function validarPuesto(equipoId, { nombre, zonaId, fijo, actividades }, exceptoId) {
  const nombreLimpio = nombre?.trim().replace(/\s+/g, " ");
  if (!nombreLimpio) errorApi("Escribe el nombre del puesto.");
  const repetido = datos().puestos.some(
    (p) => p.equipoId === equipoId && p.id !== exceptoId && p.nombre.toLowerCase() === nombreLimpio.toLowerCase()
  );
  if (repetido) errorApi(`Ya hay un puesto llamado "${nombreLimpio}".`);
  if (!datos().zonas.some((z) => z.id === zonaId && z.equipoId === equipoId)) errorApi("Elige la zona del puesto.");
  return {
    nombre: nombreLimpio,
    zonaId,
    fijo: Boolean(fijo),
    actividades: (actividades ?? []).map((a) => a.trim()).filter(Boolean),
  };
}

/** Horas que suma una persona en la semana de una fecha, sumando todos los equipos */
function horasDeLaSemana(personaId, fechaISO) {
  const dias = obtenerDiasSemana(obtenerLunes(new Date(`${fechaISO}T00:00`))).map(aFechaISO);
  let total = 0;
  for (const asignacion of datos().asignaciones.values()) {
    if (asignacion.personaId === personaId && dias.includes(asignacion.fecha) && asignacion.tipo === TIPOS_DIA.TURNO) {
      total += calcularHoras(asignacion.horaInicio, asignacion.horaFin);
    }
  }
  return total;
}

/** Un préstamo con los nombres que necesita la pantalla (el backend devolverá lo mismo) */
function prestamoConNombres(prestamo) {
  const { equipos, colaboradores, puestos } = datos();
  return {
    ...copiar(prestamo),
    colaboradorNombre: colaboradores.find((c) => c.id === prestamo.colaboradorId)?.nombre ?? "—",
    puestoNombre: puestos.find((p) => p.id === prestamo.puestoId)?.nombre ?? "—",
    equipoOrigenNombre: equipos.find((e) => e.id === prestamo.equipoOrigenId)?.nombre ?? "—",
    equipoDestinoNombre: equipos.find((e) => e.id === prestamo.equipoDestinoId)?.nombre ?? "—",
  };
}

/* ---------- Ayudantes de las solicitudes ---------- */

/** Las solicitudes que siguen abiertas (esperan al compañero o al líder) */
const SOLICITUD_ABIERTA = [ESTADOS_SOLICITUD.ESPERA_COMPANERO, ESTADOS_SOLICITUD.PENDIENTE];

/** Una asignación resumida, con el nombre del puesto (o null si ese día no tiene nada) */
function resumenAsignacion(asignacion) {
  if (!asignacion) return null;
  const puesto = datos().puestos.find((p) => p.id === asignacion.puestoId);
  return {
    tipo: asignacion.tipo,
    puestoNombre: puesto?.nombre ?? null,
    horaInicio: asignacion.horaInicio ?? null,
    horaFin: asignacion.horaFin ?? null,
    tipoAusencia: asignacion.tipoAusencia ?? null,
  };
}

/** Lo que tiene una persona un día (la asignación real, sin copiar) */
function asignacionReal(personaId, fecha) {
  return datos().asignaciones.get(claveAsignacion(personaId, fecha));
}

/** Una solicitud con los nombres que necesita la pantalla (el backend devolverá lo mismo) */
function solicitudConNombres(solicitud) {
  const nombreDe = (id) => datos().colaboradores.find((c) => c.id === id)?.nombre ?? "—";
  return {
    ...copiar(solicitud),
    solicitanteNombre: nombreDe(solicitud.solicitanteId),
    companeroNombre: solicitud.companeroId ? nombreDe(solicitud.companeroId) : null,
  };
}

/** ¿Esta persona ya tiene una solicitud abierta que toque ese día? */
function tieneSolicitudAbierta(personaId, fechas) {
  return datos().solicitudes.some(
    (s) =>
      SOLICITUD_ABIERTA.includes(s.estado) &&
      (s.solicitanteId === personaId || s.companeroId === personaId) &&
      [s.fecha, s.fechaCompanero].some((f) => f && fechas.includes(f))
  );
}

/** Guarda (o reemplaza) lo que tiene una persona un día, con todos los campos */
function ponerAsignacion(personaId, fecha, equipoId, campos) {
  datos().asignaciones.set(claveAsignacion(personaId, fecha), {
    puestoId: null,
    horaInicio: null,
    horaFin: null,
    tipoAusencia: null,
    ...campos,
    // Van al final para que ganen: en un intercambio "campos" trae la persona y el día del otro
    personaId,
    fecha,
    equipoId,
  });
}

/**
 * Comprueba que varios cambios de asignación no superen
 * el límite semanal individual de cada colaborador.
 */
function validarLimiteSemanalDeCambios(cambios) {
  const grupos = new Map();

  for (const cambio of cambios) {
    const lunes = aFechaISO(
      obtenerLunes(new Date(`${cambio.fecha}T00:00`))
    );

    const clave = `${cambio.personaId}|${lunes}`;

    if (!grupos.has(clave)) {
      grupos.set(clave, {
        personaId: cambio.personaId,
        fecha: cambio.fecha,
        cambios: [],
      });
    }

    grupos.get(clave).cambios.push(cambio);
  }

  for (const grupo of grupos.values()) {
    let totalSemanal = horasDeLaSemana(
      grupo.personaId,
      grupo.fecha
    );

    for (const cambio of grupo.cambios) {
      const actual = asignacionReal(
        cambio.personaId,
        cambio.fecha
      );

      // Descontar el turno que tenía antes.
      if (actual?.tipo === TIPOS_DIA.TURNO) {
        totalSemanal -= calcularHoras(
          actual.horaInicio,
          actual.horaFin
        );
      }

      // Sumar el turno que tendrá después.
      if (cambio.asignacionNueva?.tipo === TIPOS_DIA.TURNO) {
        totalSemanal += calcularHoras(
          cambio.asignacionNueva.horaInicio,
          cambio.asignacionNueva.horaFin
        );
      }
    }

    const colaborador = datos().colaboradores.find(
      (c) => c.id === grupo.personaId
    );

    if (!colaborador) {
      errorApi("No se encontró a uno de los colaboradores.");
    }

    const limite = colaborador.horasSemanales ?? 42;

    if (totalSemanal > limite) {
      errorApi(
        `${colaborador.nombre} tiene un límite de ${limite} horas semanales y quedaría con ${totalSemanal} horas.`
      );
    }
  }
}

/**
 * Al aprobar: aplica la solicitud al calendario (queda "sin publicar" hasta que el líder publique).
 * Antes de cambiar nada revisa que el día siga como cuando se pidió.
 */
function aplicarSolicitud(solicitud) {
  const { tipo, solicitanteId, fecha, equipoId } = solicitud;

  // Quien pidió (y el compañero, en un intercambio) tiene que seguir activo y en este equipo
  const nombreEquipoDe = (id) => datos().equipos.find((e) => e.id === id)?.nombre ?? "otro equipo";
  for (const personaId of [solicitanteId, solicitud.companeroId].filter(Boolean)) {
    const persona = datos().colaboradores.find((c) => c.id === personaId);
    if (!persona || !estaActivo(persona) || persona.equipoId !== equipoId) {
      errorApi(`${persona?.nombre ?? "Esa persona"} ya no está activa en este equipo. Rechaza la solicitud.`);
    }
  }

  const actual = asignacionReal(solicitanteId, fecha);

  const sigueConTurno =
    actual?.tipo === TIPOS_DIA.TURNO &&
    actual.equipoId === equipoId;

  if (tipo === TIPOS_SOLICITUD.CAMBIO_HORARIO) {
    if (!sigueConTurno) {
      errorApi(
        "Ese día ya no tiene turno: el calendario cambió después de la solicitud."
      );
    }

    // Comprobar el límite semanal antes de cambiar el horario.
    validarLimiteSemanalDeCambios([
      {
        personaId: solicitanteId,
        fecha,
        asignacionNueva: {
          ...actual,
          horaInicio: solicitud.horaInicio,
          horaFin: solicitud.horaFin,
        },
      },
    ]);

    actual.horaInicio = solicitud.horaInicio;
    actual.horaFin = solicitud.horaFin;

  } else if (tipo === TIPOS_SOLICITUD.DIA_LIBRE) {
    if (!sigueConTurno) {
      errorApi(
        "Ese día ya no tiene turno: el calendario cambió después de la solicitud."
      );
    }

    ponerAsignacion(
      solicitanteId,
      fecha,
      equipoId,
      { tipo: TIPOS_DIA.DESCANSO }
    );

  } else if (tipo === TIPOS_SOLICITUD.AUSENCIA) {
    // Si ese día trabaja prestada en otro equipo, ese día es de ese equipo: no se pisa su turno
    if (actual && actual.equipoId !== equipoId) {
      errorApi(
        `Ese día está programada en ${nombreEquipoDe(actual.equipoId)} (préstamo). ` +
        "Pídele a ese líder que marque la ausencia, o rechaza la solicitud."
      );
    }

    ponerAsignacion(
      solicitanteId,
      fecha,
      equipoId,
      {
        tipo: TIPOS_DIA.AUSENCIA,
        tipoAusencia: solicitud.tipoAusencia,
      }
    );

  } else {
    // INTERCAMBIO: cada persona recibe lo que tenía la otra.
    const companeroId = solicitud.companeroId;
    const dias = [...new Set([fecha, solicitud.fechaCompanero])];

    // Lo mismo que se revisó al pedirlo, otra vez: el calendario pudo cambiar mientras esperaba
    // (p. ej. a uno de los dos lo prestaron a otro equipo, o le marcaron una ausencia)
    for (const dia of dias) {
      for (const asignacion of [asignacionReal(solicitanteId, dia), asignacionReal(companeroId, dia)]) {
        if (asignacion && asignacion.equipoId !== equipoId) {
          errorApi(
            `Uno de esos días ya es de ${nombreEquipoDe(asignacion.equipoId)} (préstamo): ` +
            "el calendario cambió después de la solicitud. Rechaza la solicitud."
          );
        }
        if (asignacion?.tipo === TIPOS_DIA.AUSENCIA) {
          errorApi("Uno de esos días ahora tiene una ausencia: el calendario cambió después de la solicitud. Rechaza la solicitud.");
        }
      }
    }

    const problema = problemaDeRestriccionEnIntercambio(
      solicitanteId,
      companeroId,
      dias
    );

    if (problema) {
      errorApi(
        `${problema.persona.nombre} no puede hacer ${problema.puesto.nombre} (tiene una restricción para ese puesto). ` +
        "Rechaza la solicitud, o cambia los puestos en el calendario antes de aprobar."
      );
    }

    const cambios = [];

    for (const dia of dias) {
      const mio = asignacionReal(solicitanteId, dia);
      const suyo = asignacionReal(companeroId, dia);

      cambios.push(
        {
          personaId: solicitanteId,
          fecha: dia,
          asignacionNueva: suyo,
        },
        {
          personaId: companeroId,
          fecha: dia,
          asignacionNueva: mio,
        }
      );
    }

    // Comprobar las horas de ambos antes de modificar el calendario.
    validarLimiteSemanalDeCambios(cambios);

    // Aplicar el intercambio.
    for (const dia of dias) {
      const mio = asignacionReal(solicitanteId, dia);
      const suyo = asignacionReal(companeroId, dia);

      datos().asignaciones.delete(
        claveAsignacion(solicitanteId, dia)
      );

      datos().asignaciones.delete(
        claveAsignacion(companeroId, dia)
      );

      if (suyo) {
        ponerAsignacion(
          solicitanteId,
          dia,
          suyo.equipoId,
          { ...suyo }
        );
      }

      if (mio) {
        ponerAsignacion(
          companeroId,
          dia,
          mio.equipoId,
          { ...mio }
        );
      }
    }
  }
}

/** ¿Hay un préstamo aprobado para que esta persona trabaje en ese equipo ese día? */
function tienePrestamoAprobado(personaId, fecha, equipoId) {
  return datos().prestamos.some(
    (p) =>
      p.colaboradorId === personaId &&
      p.fecha === fecha &&
      p.equipoDestinoId === equipoId &&
      p.estado === ESTADOS_PRESTAMO.APROBADO
  );
}

/** Quién tiene la sesión abierta en esta pestaña: { tipo: "usuario" | "colaborador", id } */
const CLAVE_SESION = "turnos.sesion";

function guardarSesion(sesion) {
  try {
    sessionStorage.setItem(CLAVE_SESION, JSON.stringify(sesion));
  } catch {
    // Si el navegador no deja guardar, la sesión dura hasta recargar
  }
}

function leerSesion() {
  try {
    return JSON.parse(sessionStorage.getItem(CLAVE_SESION));
  } catch {
    return null;
  }
}

/** Un colaborador visto como usuario de la app (rol COLABORADOR) */
function usuarioDeColaborador(colaborador) {
  return {
    id: colaborador.id,
    nombre: colaborador.nombre,
    correo: colaborador.correo,
    rol: ROLES.COLABORADOR,
    equipoId: colaborador.equipoId,
  };
}

/* ============================================================
   LA API
   ============================================================ */

const api = {
  modoDemo() {
    return CONFIG.API_URL === "";
  },

  /* ---------- Sesión ---------- */

  /**
   * POST /auth/ingresar. Devuelve el usuario { id, nombre, correo, rol, equipoId }.
   * Busca primero entre los usuarios (admin y líderes) y luego entre los colaboradores activos con correo.
   */
  async iniciarSesion(correo, contrasena) {
    if (!correo || !contrasena) errorApi("Escribe tu correo y tu contraseña.");
    const buscado = correo.trim().toLowerCase();
    const { usuarios, colaboradores } = datos();

    // Modo demo: la contraseña no se revisa. El backend la comparará con la guardada (cifrada)
    const usuario = usuarios.find((u) => u.correo.toLowerCase() === buscado);
    if (usuario) {
      guardarSesion({ tipo: "usuario", id: usuario.id });
      return copiar(usuario);
    }
    const colaborador = colaboradores.find((c) => c.correo?.toLowerCase() === buscado && estaActivo(c));
    // Mismo mensaje si falla el correo o la contraseña: así no se sabe qué correos existen
    if (!colaborador) errorApi("Correo o contraseña incorrectos.");
    guardarSesion({ tipo: "colaborador", id: colaborador.id });
    return usuarioDeColaborador(colaborador);
  },

  /** POST /auth/salir */
  async cerrarSesion() {
    try {
      sessionStorage.removeItem(CLAVE_SESION);
    } catch {
      // nada que borrar
    }
  },

  /** GET /auth/yo. El usuario con sesión abierta, o null */
  async usuarioActual() {
    const sesion = leerSesion();
    if (!sesion) return null;
    if (sesion.tipo === "usuario") {
      const usuario = datos().usuarios.find((u) => u.id === sesion.id);
      return usuario ? copiar(usuario) : null;
    }
    // Un colaborador desactivado pierde el acceso aunque tuviera la sesión abierta
    const colaborador = datos().colaboradores.find((c) => c.id === sesion.id && estaActivo(c));
    return colaborador ? usuarioDeColaborador(colaborador) : null;
  },

  /** Solo modo demo: usuarios de prueba para la pantalla de ingreso (admin, líderes y 2 colaboradores) */
  usuariosDePrueba() {
    if (!this.modoDemo()) return [];
    const { usuarios, colaboradores } = datos();
    // Solo personas INVENTADAS (@demo.test): en la página de ingreso nunca se muestra un nombre real
    const esDePrueba = (c) => c.correo?.toLowerCase().endsWith("@demo.test");
    const conCorreo = colaboradores.filter((c) => esDePrueba(c) && estaActivo(c)).slice(0, 2);
    return [...copiar(usuarios), ...conCorreo.map(usuarioDeColaborador)];
  },

  /** Solo modo demo: borra todo lo que se programó en esta pestaña y vuelve a los datos de demo.js */
  reiniciarDemo() {
    try {
      sessionStorage.removeItem(CLAVE_DATOS_DEMO);
    } catch {
      // nada que borrar
    }
    baseDemo = null;
  },

  /* ---------- Equipos (el admin ve y crea; los líderes solo leen los nombres) ---------- */

  /** GET /equipos. Cada uno con el nombre de su líder y cuántas personas tiene */
  async listarEquipos() {
    const { equipos, usuarios, colaboradores } = datos();
    return equipos.map((equipo) => ({
      ...copiar(equipo),
      liderNombre: usuarios.find((u) => u.id === equipo.liderId)?.nombre ?? "Sin líder",
      horarios: horariosCompletos(entradasDe(equipo)),
      cantidadPersonal: colaboradores.filter((c) => c.equipoId === equipo.id && estaActivo(c) && !esApoyo(c)).length,
    }));
  },

  /**
   * POST /equipos (solo admin). Crea el equipo y su líder.
   * copiarPuestosDe: id de otro equipo para copiarle las zonas y los puestos (o null).
   */
  async crearEquipo({ nombre, liderNombre, liderCorreo, copiarPuestosDe }) {
    const base = datos();
    if (!nombre?.trim() || !liderNombre?.trim() || !liderCorreo?.trim()) {
      errorApi("Escribe el nombre del equipo, el del líder y su correo.");
    }
    if (base.equipos.some((e) => e.nombre.toLowerCase() === nombre.trim().toLowerCase())) {
      errorApi(`Ya existe un equipo llamado "${nombre.trim()}".`);
    }
    if (!FORMATO_CORREO.test(liderCorreo.trim())) errorApi("El correo del líder no tiene un formato válido.");
    if (copiarPuestosDe != null && !base.equipos.some((e) => e.id === copiarPuestosDe)) {
      errorApi("No se encontró el equipo del que se van a copiar los puestos.");
    }
    // Revisa líderes, admin Y colaboradores: con un correo repetido, esa persona entraría como líder
    if (correoEnUso(liderCorreo.trim(), null)) {
      errorApi(`El correo ${liderCorreo.trim()} ya lo usa otra persona.`);
    }

    const equipoId = base.siguienteId++;
    const liderId = base.siguienteId++;
    base.usuarios.push({ id: liderId, nombre: liderNombre.trim(), correo: liderCorreo.trim(), rol: ROLES.LIDER, equipoId });
    const deDondeCopiar = base.equipos.find((e) => e.id === copiarPuestosDe);
    base.equipos.push({
      id: equipoId,
      nombre: nombre.trim(),
      liderId,
      horarios: copiar(deDondeCopiar ? entradasDe(deDondeCopiar) : entradasDeConfig()),
    });

    // Copiar zonas y puestos con id nuevos (cada equipo es dueño de los suyos)
    if (copiarPuestosDe) {
      const idZonaNueva = new Map();
      for (const zona of base.zonas.filter((z) => z.equipoId === copiarPuestosDe)) {
        const id = base.siguienteId++;
        idZonaNueva.set(zona.id, id);
        base.zonas.push({ ...zona, id, equipoId });
      }
      for (const puesto of base.puestos.filter((p) => p.equipoId === copiarPuestosDe)) {
        base.puestos.push({ ...copiar(puesto), id: base.siguienteId++, zonaId: idZonaNueva.get(puesto.zonaId), equipoId });
      }
    }
    guardarBase();
    return copiar(base.equipos.find((e) => e.id === equipoId));
  },

  /**
   * PUT /equipos/{id}/horarios. El líder cambia las horas de entrada de su equipo.
   * entradas: { AM: { 8: "06:00", 9: "06:00" }, DIA: {...}, PM: {...} }
   */
  async actualizarHorariosEquipo(equipoId, entradas) {
    const equipo = datos().equipos.find((e) => e.id === equipoId);
    if (!equipo) errorApi("No se encontró el equipo.");
    equipo.horarios = validarEntradas(entradas);
    guardarBase();
    return horariosCompletos(equipo.horarios);
  },

  /* ---------- Zonas, puestos y personal de un equipo ---------- */

  /** GET /equipos/{id}/zonas */
  async listarZonas(equipoId) {
    return copiar(datos().zonas.filter((z) => z.equipoId === equipoId));
  },

  /** GET /equipos/{id}/puestos (cada puesto con sus actividades) */
  async listarPuestos(equipoId) {
    return copiar(datos().puestos.filter((p) => p.equipoId === equipoId));
  },

  /**
   * GET /equipos/{id}/colaboradores. Sin equipoId: todos (solo admin, para traslados).
   * Por defecto solo los activos; con incluirInactivos también los desactivados (pantalla de gestión).
   */
  async listarColaboradores(equipoId, { incluirInactivos = false } = {}) {
    const lista = datos().colaboradores.filter(
      (c) =>
        !esApoyo(c) && // el apoyo no es personal: se pide aparte con listarApoyos
        (equipoId === undefined || c.equipoId === equipoId) &&
        (incluirInactivos || estaActivo(c))
    );
    return copiar(lista);
  },

  /**
   * GET /equipos/{id}/apoyos. Los cupos de apoyo ACTIVOS del equipo (gente de una empresa tercera).
   * Cada cupo es una fila del calendario: si llegan 3 personas, se usan 3 cupos ese día.
   */
  async listarApoyos(equipoId) {
    return copiar(datos().colaboradores.filter((c) => esApoyo(c) && c.equipoId === equipoId && estaActivo(c)));
  },

  /** POST /equipos/{id}/apoyos. Agrega un cupo de apoyo: "Apoyo 3", "Apoyo 4"... */
  async agregarApoyo(equipoId) {
    const base = datos();
    if (!base.equipos.some((e) => e.id === equipoId)) errorApi("No se encontró el equipo.");

    // El primer número libre entre los cupos activos (si quitaron el 2, el nuevo vuelve a ser el 2)
    const usados = new Set(
      base.colaboradores.filter((c) => esApoyo(c) && c.equipoId === equipoId && estaActivo(c)).map((c) => c.nombre)
    );
    let numero = 1;
    while (usados.has(`Apoyo ${numero}`)) numero++;
    if (numero > 10) errorApi("Un equipo puede tener máximo 10 cupos de apoyo.");

    const apoyo = { id: base.siguienteId++, nombre: `Apoyo ${numero}`, apoyo: true, equipoId, activo: true };
    base.colaboradores.push(apoyo);
    guardarBase();
    return copiar(apoyo);
  },

  /**
   * DELETE /apoyos/{id}. Quita un cupo de apoyo.
   * Igual que al desactivar a una persona: no puede tener turnos de hoy en adelante.
   * Si tuvo turnos antes, se desactiva (para no dañar el historial); si nunca tuvo, se borra.
   */
  async quitarApoyo(apoyoId) {
    const base = datos();
    const apoyo = base.colaboradores.find((c) => c.id === apoyoId && esApoyo(c));
    if (!apoyo) errorApi("No se encontró ese cupo de apoyo.");

    const hoy = aFechaISO(new Date());
    const suyas = [...base.asignaciones.values()].filter((a) => a.personaId === apoyoId);
    const pendientes = suyas.filter((a) => a.fecha >= hoy).length;
    if (pendientes > 0) {
      errorApi(`${apoyo.nombre} tiene ${pendientes} turno(s) de hoy en adelante. Quítalos del calendario primero.`);
    }

    if (suyas.length > 0) apoyo.activo = false;
    else base.colaboradores = base.colaboradores.filter((c) => c.id !== apoyoId);
    guardarBase();
  },

  /** GET /colaboradores?ids=... Datos de personas de otros equipos que aparecen en mi semana */
  async obtenerColaboradores(ids) {
    return copiar(datos().colaboradores.filter((c) => ids.includes(c.id)));
  },

  /* ---------- Gestión del personal (líder de su equipo, o admin) ---------- */

  /**
   * POST /equipos/{id}/colaboradores. Agrega una persona al equipo.
   * datos: { nombre, correo, puestosPermitidos, puestosNoPermitidos }
   */
  async crearColaborador(equipoId, datosPersona) {
    const base = datos();
    const limpio = validarColaborador(equipoId, datosPersona, null);

    const colaborador = {
      id: base.siguienteId++,
      equipoId,
      activo: true,
      ...limpio,
    };

    base.colaboradores.push(colaborador);

    guardarBase();

    return copiar(colaborador);
  },

  /** PUT /colaboradores/{id}. Cambia nombre, correo y restricciones */
  async actualizarColaborador(colaboradorId, datosPersona) {
    const colaborador = datos().colaboradores.find(
      (c) => c.id === colaboradorId
    );

    if (!colaborador) {
      errorApi("No se encontró a esa persona.");
    }

    const limpio = validarColaborador(
      colaborador.equipoId,
      datosPersona,
      colaboradorId
    );

    delete colaborador.puestosPermitidos;
    delete colaborador.puestosNoPermitidos;

    Object.assign(colaborador, limpio);

    guardarBase();

    return copiar(colaborador);
  },

  /**
   * PUT /colaboradores/{id}/estado. Desactiva (ya no trabaja aquí) o reactiva a una persona.
   * No se borra: sus turnos anteriores se conservan. Para desactivar, no puede tener nada programado de hoy en adelante.
   */
  async cambiarEstadoColaborador(colaboradorId, activo) {
    const colaborador = datos().colaboradores.find(
      (c) => c.id === colaboradorId
    );

    if (!colaborador) {
      errorApi("No se encontró a esa persona.");
    }

    if (typeof activo !== "boolean") {
      errorApi("El estado del colaborador no es válido.");
    }

    if (!activo) {
      const hoy = aFechaISO(new Date());

      const pendientes = [...datos().asignaciones.values()].filter(
        (asignacion) =>
          asignacion.personaId === colaboradorId &&
          asignacion.fecha >= hoy &&
          asignacion.tipo === TIPOS_DIA.TURNO
      );

      if (pendientes.length > 0) {
        errorApi(
          `Tiene ${pendientes.length} día(s) programado(s) de hoy en adelante. Quítalos del calendario primero.`
        );
      }
    }

    colaborador.activo = activo;

    guardarBase();

    return copiar(colaborador);
  },

  /* ---------- Gestión de zonas y puestos ---------- */

  /** POST /equipos/{id}/zonas */
  async crearZona(equipoId, nombre) {
    const base = datos();
    const limpio = validarNombreZona(equipoId, nombre, null);
    const zona = { id: base.siguienteId++, equipoId, nombre: limpio };
    base.zonas.push(zona);
    guardarBase();
    return copiar(zona);
  },

  /** PUT /zonas/{id}. Cambia el nombre */
  async renombrarZona(zonaId, nombre) {
    const zona = datos().zonas.find((z) => z.id === zonaId);
    if (!zona) errorApi("No se encontró la zona.");
    zona.nombre = validarNombreZona(zona.equipoId, nombre, zonaId);
    guardarBase();
    return copiar(zona);
  },

  /** DELETE /zonas/{id}. Solo si ya no tiene puestos */
  async eliminarZona(zonaId) {
    const base = datos();
    if (base.puestos.some((p) => p.zonaId === zonaId)) errorApi("La zona todavía tiene puestos. Muévelos o quítalos primero.");
    base.zonas = base.zonas.filter((z) => z.id !== zonaId);
    guardarBase();
  },

  /** POST /equipos/{id}/puestos. datos: { nombre, zonaId, fijo, actividades } */
  async crearPuesto(equipoId, datosPuesto) {
    const base = datos();
    const limpio = validarPuesto(equipoId, datosPuesto, null);
    const puesto = { id: base.siguienteId++, equipoId, ...limpio };
    base.puestos.push(puesto);
    guardarBase();
    return copiar(puesto);
  },

  /** PUT /puestos/{id} */
  async actualizarPuesto(puestoId, datosPuesto) {
    const puesto = datos().puestos.find((p) => p.id === puestoId);
    if (!puesto) errorApi("No se encontró el puesto.");
    Object.assign(puesto, validarPuesto(puesto.equipoId, datosPuesto, puestoId));
    guardarBase();
    return copiar(puesto);
  },

  /** DELETE /puestos/{id}. Solo si nunca se ha usado en un turno (para no dañar el historial) */
  async eliminarPuesto(puestoId) {
    const base = datos();
    const usado =
      [...base.asignaciones.values()].some((a) => a.puestoId === puestoId) ||
      base.prestamos.some((p) => p.puestoId === puestoId);
    if (usado) errorApi("Este puesto ya tiene turnos guardados: no se puede quitar sin dañar el historial.");
    base.puestos = base.puestos.filter((p) => p.id !== puestoId);
    // Nadie queda con una restricción hacia un puesto que ya no existe
    for (const colaborador of base.colaboradores) {
      for (const campo of ["puestosPermitidos", "puestosNoPermitidos"]) {
        if (!colaborador[campo]) continue;
        colaborador[campo] = colaborador[campo].filter((id) => id !== puestoId);
        if (colaborador[campo].length === 0) delete colaborador[campo];
      }
    }
    guardarBase();
  },

  /**
   * PUT /colaboradores/{id}/equipo (solo admin). Traslada a una persona a otro equipo.
   * Sus asignaciones viejas NO se mueven: siguen siendo del equipo de ese momento.
   * Sus restricciones se borran, porque eran puestos del equipo anterior.
   */
  async trasladarColaborador(colaboradorId, equipoDestinoId) {
    const colaborador = datos().colaboradores.find((c) => c.id === colaboradorId);
    if (!colaborador) errorApi("No se encontró a esa persona.");
    if (esApoyo(colaborador)) errorApi("El apoyo no es una persona del equipo: no se puede trasladar.");
    if (colaborador.equipoId === equipoDestinoId) errorApi("Esa persona ya está en ese equipo.");
    if (!datos().equipos.some((e) => e.id === equipoDestinoId)) errorApi("No se encontró el equipo de destino.");

    // Igual que al desactivar: no puede llevarse turnos pendientes del equipo anterior
    const hoy = aFechaISO(new Date());
    const pendientes = [...datos().asignaciones.values()].filter(
      (a) => a.personaId === colaboradorId && a.fecha >= hoy && a.tipo === TIPOS_DIA.TURNO
    ).length;
    if (pendientes > 0) {
      errorApi(`Tiene ${pendientes} turno(s) de hoy en adelante. Su líder tiene que quitarlos del calendario primero.`);
    }
    // Sus solicitudes abiertas eran para el líder anterior: ya no tienen sentido
    for (const solicitud of datos().solicitudes) {
      if (SOLICITUD_ABIERTA.includes(solicitud.estado) && [solicitud.solicitanteId, solicitud.companeroId].includes(colaboradorId)) {
        solicitud.estado = ESTADOS_SOLICITUD.CANCELADA;
      }
    }

    colaborador.equipoId = equipoDestinoId;
    delete colaborador.puestosPermitidos;
    delete colaborador.puestosNoPermitidos;
    guardarBase();
    return copiar(colaborador);
  },

  /* ---------- Asignaciones ---------- */

  /**
   * GET /equipos/{id}/asignaciones?desde=...&hasta=...
   * Devuelve las del equipo (aunque sean de personas prestadas o trasladadas)
   * y TODAS las de su personal actual (aunque estén en otro equipo), para que
   * las horas y los descansos de la semana se cuenten completos.
   */
  async listarAsignaciones(equipoId, desde, hasta) {
    const miembros = miembrosDe(equipoId);
    return copiar(
      [...datos().asignaciones.values()].filter(
        (a) => a.fecha >= desde && a.fecha <= hasta && (a.equipoId === equipoId || miembros.has(a.personaId))
      )
    );
  },

  /** PUT /asignaciones. Crea o reemplaza la asignación de una persona en un día */
  async guardarAsignacion(asignacion) {
    const { personaId, fecha, equipoId } = asignacion;

    if (!equipoId) {
      errorApi("Falta el equipo de la asignación.");
    }

    const actual = datos().asignaciones.get(
      claveAsignacion(personaId, fecha)
    );

    if (actual && actual.equipoId !== equipoId) {
      errorApi("Ese día esta persona ya está programada en otro equipo.");
    }

    const colaborador = datos().colaboradores.find(
      (c) => c.id === personaId
    );

    if (!colaborador) errorApi("No se encontró a esa persona.");

    if (!estaActivo(colaborador)) {
      errorApi(
        'Esta persona está desactivada. Reactívala en "Personal y puestos" para programarla.'
      );
    }

    if (
      !miembrosDe(equipoId).has(personaId) &&
      !tienePrestamoAprobado(personaId, fecha, equipoId)
    ) {
      errorApi("Esta persona no es de tu equipo. Pídela prestada a su líder.");
    }

    // Las mismas reglas que revisa el formulario: la api NO confía en la pantalla
    // (con backend, cualquiera podría mandar datos sin pasar por el formulario)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha ?? "")) errorApi("La fecha no es válida.");
    if (!Object.values(TIPOS_DIA).includes(asignacion.tipo)) errorApi("Elige turno, descanso o ausencia.");

    let puesto = null;
    if (asignacion.tipo === TIPOS_DIA.TURNO) {
      puesto = datos().puestos.find((p) => p.id === asignacion.puestoId && p.equipoId === equipoId);
      if (!puesto) errorApi("Selecciona un puesto de este equipo.");
      try {
        calcularHoras(asignacion.horaInicio, asignacion.horaFin);
      } catch (error) {
        errorApi(error.message);
      }
      const fuera = fueraDeHorario(asignacion.horaInicio, asignacion.horaFin);
      if (fuera) errorApi(fuera);
      if (!puedeHacer(colaborador, puesto)) {
        errorApi(`${colaborador.nombre} tiene restricción para ${puesto.nombre}. Elige otro puesto.`);
      }
    }
    if (asignacion.tipo === TIPOS_DIA.AUSENCIA && !TIPOS_AUSENCIA.some((t) => t.id === asignacion.tipoAusencia)) {
      errorApi("Selecciona el tipo de ausencia.");
    }

    // El apoyo solo tiene turnos: no descansa ni se ausenta (si no viene, se quita y ya)
    if (esApoyo(colaborador) && asignacion.tipo !== TIPOS_DIA.TURNO) {
      errorApi("Al apoyo solo se le asignan turnos.");
    }

    // Validar el límite semanal únicamente para los turnos (el apoyo no tiene límite).
    if (asignacion.tipo === TIPOS_DIA.TURNO && colaborador && !esApoyo(colaborador)) {
      const horasActuales = horasDeLaSemana(personaId, fecha);

      // Si ya tenía un turno ese día, se descuentan sus horas anteriores.
      const horasAnteriores =
        actual?.tipo === TIPOS_DIA.TURNO
          ? calcularHoras(actual.horaInicio, actual.horaFin)
          : 0;

      const horasNuevas = calcularHoras(
        asignacion.horaInicio,
        asignacion.horaFin
      );

      const totalSemanal = horasActuales - horasAnteriores + horasNuevas;
      const limiteSemanal = colaborador.horasSemanales ?? 42;

      if (totalSemanal > limiteSemanal) {
        errorApi(
          `Este turno supera las horas semanales permitidas. ` +
          `La persona tiene un límite de ${limiteSemanal} horas y quedaría con ${totalSemanal} horas.`
        );
      }
    }

    // Solo se guardan los campos conocidos (nada de lo que la pantalla mande "de más"),
    // y los que no aplican quedan en null: un descanso no tiene puesto ni horas
    const esTurno = asignacion.tipo === TIPOS_DIA.TURNO;
    const guardada = {
      personaId,
      fecha,
      equipoId,
      tipo: asignacion.tipo,
      puestoId: esTurno ? puesto.id : null,
      horaInicio: esTurno ? asignacion.horaInicio : null,
      horaFin: esTurno ? asignacion.horaFin : null,
      tipoAusencia: asignacion.tipo === TIPOS_DIA.AUSENCIA ? asignacion.tipoAusencia : null,
    };

    // Quién vino de apoyo ese día (opcional). Solo tiene sentido en el cupo de apoyo
    const nombreApoyo = esApoyo(colaborador) ? (asignacion.nombreApoyo ?? "").trim() : "";
    if (nombreApoyo.length > 80) errorApi("El nombre del apoyo es muy largo (máximo 80 letras).");
    if (nombreApoyo) guardada.nombreApoyo = nombreApoyo;
    else delete guardada.nombreApoyo;

    datos().asignaciones.set(
      claveAsignacion(personaId, fecha),
      guardada
    );

    guardarBase();

    return copiar(guardada);
  },

  /**
   * PUT /asignaciones/lote. Guarda VARIAS asignaciones (p. ej. la semana generada): todas o ninguna.
   * Se guardan una por una, en orden (así cada una se revisa con las anteriores ya puestas:
   * las horas de la semana se van sumando). Si una falla, se deshace todo lo de este lote.
   * Con backend esto será una transacción (@Transactional): si algo falla, la base no cambia.
   */
  async guardarAsignaciones(lista) {
    const base = datos();
    const respaldo = new Map(base.asignaciones); // cómo estaba antes del lote
    const guardadas = [];
    try {
      for (const asignacion of lista) {
        guardadas.push(await this.guardarAsignacion(asignacion));
      }
    } catch (error) {
      base.asignaciones = respaldo;
      guardarBase();
      const cual = guardadas.length + 1;
      throw new Error(`No se guardó nada. Falló la asignación ${cual} de ${lista.length}: ${error.message}`);
    }
    return guardadas;
  },

  /** DELETE /asignaciones/{personaId}/{fecha}. Solo el equipo dueño de la asignación la puede borrar */
  async eliminarAsignacion(personaId, fecha, equipoId) {
    const clave = claveAsignacion(personaId, fecha);
    const actual = datos().asignaciones.get(clave);
    if (actual && actual.equipoId !== equipoId) errorApi("Esta asignación es de otro equipo.");
    datos().asignaciones.delete(clave);
    guardarBase();
  },

  /* ---------- Publicar la semana ---------- */

  /**
   * GET /equipos/{id}/semanas/{lunes}/publicacion
   * La última versión publicada de una semana (o null si nunca se publicó).
   * lunes: "AAAA-MM-DD" del lunes de la semana.
   */
  async obtenerPublicacion(equipoId, lunes) {
    const publicacion = datos().publicaciones.find((p) => p.equipoId === equipoId && p.lunes === lunes);
    return publicacion ? copiar(publicacion) : null;
  },

  /**
   * PUT /equipos/{id}/semanas/{lunes}/publicacion
   * Guarda una COPIA de cómo está la semana del equipo ahora: eso es lo que verá el equipo.
   * Si ya estaba publicada, la copia nueva reemplaza a la anterior.
   */
  async publicarSemana(equipoId, lunes, usuarioId) {
    const base = datos();
    const dias = obtenerDiasSemana(new Date(`${lunes}T00:00`)).map(aFechaISO);
    const asignaciones = [...base.asignaciones.values()].filter((a) => a.equipoId === equipoId && dias.includes(a.fecha));
    // Vacía y nunca publicada: no hay nada que mostrar. Vacía pero YA publicada: sí se publica,
    // para que el equipo deje de ver turnos que ya se quitaron
    const yaPublicada = base.publicaciones.some((p) => p.equipoId === equipoId && p.lunes === lunes);
    if (asignaciones.length === 0 && !yaPublicada) errorApi("La semana está vacía: no hay nada que publicar.");

    const publicacion = {
      equipoId,
      lunes,
      publicadaEn: new Date().toISOString(),
      publicadaPor: usuarioId,
      asignaciones: copiar(asignaciones),
    };
    base.publicaciones = base.publicaciones.filter((p) => !(p.equipoId === equipoId && p.lunes === lunes));
    base.publicaciones.push(publicacion);
    guardarBase();
    return copiar(publicacion);
  },

  /* ---------- Portal del colaborador ---------- */

  /**
   * GET /yo/horario?lunes=AAAA-MM-DD
   * El horario PUBLICADO de un colaborador en una semana. Solo lo suyo: nunca el de los demás.
   * Con backend, el servidor sabrá quién es por la sesión (no se le pasa el id).
   * Busca en las publicaciones de TODOS los equipos: si estuvo prestado, ese día lo publicó el otro equipo.
   * Devuelve { publicada, publicadaEn, dias: [{ fecha, asignacion | null }] }
   */
  async miHorario(colaboradorId, lunes) {
    const base = datos();
    const colaborador = base.colaboradores.find((c) => c.id === colaboradorId);
    if (!colaborador) errorApi("No se encontró tu información.");

    const fechas = obtenerDiasSemana(new Date(`${lunes}T00:00`)).map(aFechaISO);
    const publicacionPropia = base.publicaciones.find((p) => p.equipoId === colaborador.equipoId && p.lunes === lunes);

    // Sus días publicados, vengan del equipo que vengan
    const porFecha = new Map();
    for (const publicacion of base.publicaciones.filter((p) => p.lunes === lunes)) {
      for (const asignacion of publicacion.asignaciones) {
        if (asignacion.personaId === colaboradorId) porFecha.set(asignacion.fecha, asignacion);
      }
    }

    return {
      publicada: Boolean(publicacionPropia),
      publicadaEn: publicacionPropia?.publicadaEn ?? null,
      dias: fechas.map((fecha) => {
        const asignacion = porFecha.get(fecha);
        if (!asignacion) return { fecha, asignacion: null };
        // Se agregan los nombres que necesita la pantalla (el backend devolverá lo mismo)
        const puesto = base.puestos.find((p) => p.id === asignacion.puestoId);
        const zona = puesto && base.zonas.find((z) => z.id === puesto.zonaId);
        return {
          fecha,
          asignacion: {
            ...copiar(asignacion),
            puestoNombre: puesto?.nombre ?? null,
            zonaNombre: zona?.nombre ?? null,
            actividades: copiar(puesto?.actividades ?? []),
            equipoNombre: base.equipos.find((e) => e.id === asignacion.equipoId)?.nombre ?? "",
            enOtroEquipo: asignacion.equipoId !== colaborador.equipoId,
          },
        };
      }),
    };
  },

  /**
   * GET /yo/equipo/horario?lunes=AAAA-MM-DD
   * El calendario PUBLICADO del equipo del colaborador, para verlo (no se puede modificar).
   * Por día: quién ocupa cada puesto, quién descansa y quién está ausente.
   * De los compañeros ausentes NO se envía el tipo de ausencia: es un dato sensible.
   */
  async horarioDeMiEquipo(colaboradorId, lunes) {
    const base = datos();
    const colaborador = base.colaboradores.find((c) => c.id === colaboradorId);
    if (!colaborador) errorApi("No se encontró tu información.");
    const equipoId = colaborador.equipoId;

    const zonas = base.zonas.filter((z) => z.equipoId === equipoId).map(({ id, nombre }) => ({ id, nombre }));
    const puestos = base.puestos
      .filter((p) => p.equipoId === equipoId)
      .map(({ id, nombre, zonaId, fijo }) => ({ id, nombre, zonaId, fijo: Boolean(fijo) }));
    const publicacion = base.publicaciones.find((p) => p.equipoId === equipoId && p.lunes === lunes);
    const horarios = horariosCompletos(entradasDe(base.equipos.find((e) => e.id === equipoId)));
    if (!publicacion) return { publicada: false, publicadaEn: null, zonas, puestos, horarios, dias: [] };

    // El apoyo sale con el nombre de quien vino ese día ("Juan (apoyo)")
    const nombreDe = (a) => nombreEnAsignacion(base.colaboradores.find((c) => c.id === a.personaId), a);
    const persona = (a) => ({ personaId: a.personaId, nombre: nombreDe(a), esTuyo: a.personaId === colaboradorId });
    const fechas = obtenerDiasSemana(new Date(`${lunes}T00:00`)).map(aFechaISO);

    return {
      publicada: true,
      publicadaEn: publicacion.publicadaEn,
      horarios,
      zonas,
      puestos,
      dias: fechas.map((fecha) => {
        const delDia = publicacion.asignaciones.filter((a) => a.fecha === fecha);
        const deTipo = (tipo) => delDia.filter((a) => a.tipo === tipo);
        return {
          fecha,
          turnos: deTipo(TIPOS_DIA.TURNO).map((a) => ({ ...persona(a), puestoId: a.puestoId, horaInicio: a.horaInicio, horaFin: a.horaFin })),
          descansos: deTipo(TIPOS_DIA.DESCANSO).map(persona),
          ausentes: deTipo(TIPOS_DIA.AUSENCIA).map(persona), // sin tipoAusencia, a propósito
        };
      }),
    };
  },

  /* ---------- Solicitudes: lo que hace el trabajador ---------- */

  /** GET /yo/companeros. Compañeros de equipo con quienes se puede intercambiar (activos y con correo) */
  async companerosParaIntercambio(colaboradorId) {
    const yo = datos().colaboradores.find((c) => c.id === colaboradorId);
    return datos()
      .colaboradores.filter((c) => c.equipoId === yo.equipoId && c.id !== colaboradorId && c.correo && estaActivo(c))
      .map(({ id, nombre }) => ({ id, nombre }));
  },

  /**
   * POST /yo/solicitudes. El trabajador pide un cambio para un día de hoy en adelante.
   * datos: { tipo, fecha, horaInicio, horaFin, tipoAusencia, companeroId, fechaCompanero, comentario }
   */
  async crearSolicitud(colaboradorId, { tipo, fecha, horaInicio, horaFin, tipoAusencia, companeroId, fechaCompanero, comentario }) {
    const base = datos();
    const yo = base.colaboradores.find((c) => c.id === colaboradorId && estaActivo(c));
    if (!yo) errorApi("No se encontró tu información.");
    if (!Object.values(TIPOS_SOLICITUD).includes(tipo)) errorApi("Elige qué necesitas.");
    if (!fecha || fecha < aFechaISO(new Date())) errorApi("Solo puedes pedir cambios de hoy en adelante.");

    const mia = asignacionReal(colaboradorId, fecha);
    const solicitud = {
      id: base.siguienteId++,
      tipo,
      equipoId: yo.equipoId,
      solicitanteId: colaboradorId,
      fecha,
      estado: ESTADOS_SOLICITUD.PENDIENTE,
      creadaEn: new Date().toISOString(),
      // Opcional y corto. La pantalla pide no escribir datos de salud
      comentario: (comentario ?? "").trim().slice(0, 200) || null,
      respondidaPor: null,
    };

    if (tipo === TIPOS_SOLICITUD.CAMBIO_HORARIO || tipo === TIPOS_SOLICITUD.DIA_LIBRE) {
      if (mia?.tipo !== TIPOS_DIA.TURNO || mia.equipoId !== yo.equipoId) errorApi("Ese día no tienes turno en tu equipo.");
    }
    if (tipo === TIPOS_SOLICITUD.CAMBIO_HORARIO) {
      if (!horaInicio || !horaFin) errorApi("Escribe la hora de entrada y la de salida.");
      try {
        calcularHoras(horaInicio, horaFin);
      } catch (error) {
        errorApi(error.message);
      }
      // Solo se bloquea salirse del horario de Comfama; si no es de 8 ni 9 h, el líder lo ve y decide
      const problema = fueraDeHorario(horaInicio, horaFin);
      if (problema) errorApi(problema);
      if (horaInicio === mia.horaInicio && horaFin === mia.horaFin) errorApi("Es el mismo horario que ya tienes.");
      Object.assign(solicitud, { horaInicio, horaFin });
    }
    if (tipo === TIPOS_SOLICITUD.AUSENCIA) {
      if (!TIPOS_AUSENCIA.some((t) => t.id === tipoAusencia)) errorApi("Elige el tipo de ausencia.");
      // Un día prestado es del otro equipo: tu líder no lo puede cambiar
      if (mia && mia.equipoId !== yo.equipoId) errorApi("Ese día trabajas en otro equipo: habla con tu líder.");
      solicitud.tipoAusencia = tipoAusencia;
    }
    if (tipo === TIPOS_SOLICITUD.INTERCAMBIO) {
      const companero = base.colaboradores.find(
        (c) => c.id === companeroId && c.equipoId === yo.equipoId && c.correo && estaActivo(c) && c.id !== colaboradorId
      );
      if (!companero) errorApi("Elige un compañero de tu equipo.");
      const otroDia = fechaCompanero || fecha;
      if (otroDia < aFechaISO(new Date())) errorApi("Solo puedes pedir cambios de hoy en adelante.");
      // Las ausencias y los días en otro equipo no se intercambian
      const involucradas = [...new Set([fecha, otroDia])].flatMap((dia) => [asignacionReal(colaboradorId, dia), asignacionReal(companero.id, dia)]);
      if (involucradas.some((a) => a?.tipo === TIPOS_DIA.AUSENCIA)) errorApi("Los días con ausencia no se pueden intercambiar.");
      if (involucradas.some((a) => a && a.equipoId !== yo.equipoId)) errorApi("Uno de esos días es de otro equipo: no se puede intercambiar.");
      // Restricciones: el mensaje NO dice quién ni qué puesto (pueden ser por salud: dato sensible)
      if (problemaDeRestriccionEnIntercambio(colaboradorId, companero.id, [...new Set([fecha, otroDia])])) {
        errorApi("Ese intercambio no es posible por los puestos de esos días. Habla con tu líder si lo necesitas.");
      }
      // ¿Cambiaría algo? (si los dos tienen lo mismo, no tiene sentido)
      const igual = [...new Set([fecha, otroDia])].every((dia) => {
        const [a, b] = [asignacionReal(colaboradorId, dia), asignacionReal(companero.id, dia)];
        return JSON.stringify(resumenAsignacion(a)) === JSON.stringify(resumenAsignacion(b));
      });
      if (igual) errorApi("Ustedes tienen lo mismo esos días: el intercambio no cambiaría nada.");
      if (tieneSolicitudAbierta(companero.id, [fecha, otroDia])) errorApi(`${companero.nombre} ya tiene una solicitud abierta para ese día.`);
      Object.assign(solicitud, { companeroId: companero.id, fechaCompanero: otroDia, estado: ESTADOS_SOLICITUD.ESPERA_COMPANERO });
    }

    const fechas = [...new Set([fecha, solicitud.fechaCompanero].filter(Boolean))];
    if (tieneSolicitudAbierta(colaboradorId, fechas)) errorApi("Ya tienes una solicitud abierta para ese día. Espera la respuesta o cancélala.");

    // Foto de cómo estaba cada día al pedirlo (para mostrar "antes" aunque el calendario cambie después)
    solicitud.antes = fechas.map((dia) => ({
      fecha: dia,
      solicitante: resumenAsignacion(asignacionReal(colaboradorId, dia)),
      companero: solicitud.companeroId ? resumenAsignacion(asignacionReal(solicitud.companeroId, dia)) : null,
    }));

    base.solicitudes.push(solicitud);
    guardarBase();
    return solicitudConNombres(solicitud);
  },

  /** GET /yo/solicitudes. mias: las que pedí. paraMi: intercambios que me proponen y esperan mi respuesta */
  async misSolicitudes(colaboradorId) {
    const { solicitudes } = datos();
    const recientesPrimero = (a, b) => b.id - a.id;
    return {
      mias: solicitudes.filter((s) => s.solicitanteId === colaboradorId).sort(recientesPrimero).map(solicitudConNombres),
      paraMi: solicitudes
        .filter((s) => s.companeroId === colaboradorId && s.estado === ESTADOS_SOLICITUD.ESPERA_COMPANERO)
        .sort(recientesPrimero)
        .map(solicitudConNombres),
    };
  },

  /** PUT /yo/solicitudes/{id}/respuesta. El compañero acepta o rechaza un intercambio */
  async responderIntercambio(solicitudId, colaboradorId, acepta) {
    const solicitud = datos().solicitudes.find((s) => s.id === solicitudId);
    if (!solicitud || solicitud.companeroId !== colaboradorId) errorApi("No se encontró la solicitud.");
    if (solicitud.estado !== ESTADOS_SOLICITUD.ESPERA_COMPANERO) errorApi("Esta solicitud ya fue respondida.");
    solicitud.estado = acepta ? ESTADOS_SOLICITUD.PENDIENTE : ESTADOS_SOLICITUD.RECHAZADA;
    solicitud.companeroAcepto = acepta;
    guardarBase();
    return solicitudConNombres(solicitud);
  },

  /** DELETE /yo/solicitudes/{id}. Quien la pidió la cancela mientras siga abierta */
  async cancelarSolicitud(solicitudId, colaboradorId) {
    const solicitud = datos().solicitudes.find((s) => s.id === solicitudId);
    if (!solicitud || solicitud.solicitanteId !== colaboradorId) errorApi("No se encontró la solicitud.");
    if (!SOLICITUD_ABIERTA.includes(solicitud.estado)) errorApi("Esta solicitud ya fue respondida.");
    solicitud.estado = ESTADOS_SOLICITUD.CANCELADA;
    guardarBase();
    return solicitudConNombres(solicitud);
  },

  /* ---------- Solicitudes: lo que hace el líder ---------- */

  /** GET /equipos/{id}/solicitudes. Todas las de su equipo, las más recientes primero */
  async listarSolicitudes(equipoId) {
    return datos()
      .solicitudes.filter((s) => s.equipoId === equipoId)
      .sort((a, b) => b.id - a.id)
      .map(solicitudConNombres);
  },

  /**
   * PUT /solicitudes/{id}. El líder aprueba o rechaza.
   * Al aprobar, el cambio se aplica al calendario y queda "sin publicar".
   */
  async responderSolicitud(solicitudId, aprobar, usuarioId) {
    const solicitud = datos().solicitudes.find((s) => s.id === solicitudId);
    if (!solicitud) errorApi("No se encontró la solicitud.");
    if (solicitud.estado !== ESTADOS_SOLICITUD.PENDIENTE) errorApi("Esta solicitud no está esperando tu respuesta.");
    if (aprobar) aplicarSolicitud(solicitud); // si no se puede aplicar, lanza el error y no cambia nada
    solicitud.estado = aprobar ? ESTADOS_SOLICITUD.APROBADA : ESTADOS_SOLICITUD.RECHAZADA;
    solicitud.respondidaPor = usuarioId;
    solicitud.respondidaEn = new Date().toISOString();
    guardarBase();
    return solicitudConNombres(solicitud);
  },

  /* ---------- Préstamos entre equipos ---------- */

  /**
   * GET /prestamos/candidatos?equipoId=...&fecha=...&horas=...
   * Personas de OTROS equipos que podrían cubrir un turno ese día:
   * sin nada asignado ese día, sin puesto fijo y sin pasar la meta de horas.
   */
  async buscarPrestables({ equipoId, fecha, horas, puestoId }) {
    const { colaboradores, equipos, asignaciones, puestos } = datos();

    // Un puesto fijo (Líder, Aprendiz) es de una persona: si falta, nadie la reemplaza, tampoco con préstamo
    const puesto = puestos.find((p) => p.id === puestoId && p.equipoId === equipoId);
    if (!puesto || puesto.fijo) return [];

    return colaboradores
      .filter((c) => c.equipoId !== equipoId && estaActivo(c) && !esApoyo(c))
      .filter((c) => !c.puestosPermitidos)
      .filter((c) => puedeHacer(c, puesto))
      .filter((c) => !asignaciones.has(claveAsignacion(c.id, fecha)))
      .map((c) => {
        const horasActuales = horasDeLaSemana(c.id, fecha);
        const horasNuevas = horasActuales + horas;
        const limiteSemanal = c.horasSemanales ?? 42;

        return {
          persona: copiar(c),
          equipoNombre:
            equipos.find((e) => e.id === c.equipoId)?.nombre ?? "—",
          horasNuevas,
          limiteSemanal,
        };
      })
      .filter((candidato) => candidato.horasNuevas <= candidato.limiteSemanal)
      .sort((a, b) => a.horasNuevas - b.horasNuevas);
  },

  /**
   * POST /prestamos. El líder de destino pide a una persona de otro equipo para un turno.
   * Queda PENDIENTE hasta que el líder de la persona lo apruebe.
   */
  async solicitarPrestamo({ colaboradorId, fecha, equipoDestinoId, puestoId, horaInicio, horaFin, solicitadoPor }) {
    const base = datos();
    const colaborador = base.colaboradores.find((c) => c.id === colaboradorId);
    if (!colaborador) errorApi("No se encontró a esa persona.");
    if (esApoyo(colaborador)) errorApi("El apoyo no se presta entre equipos.");
    if (colaborador.equipoId === equipoDestinoId) errorApi("Esa persona ya es de tu equipo.");
    const puesto = base.puestos.find((p) => p.id === puestoId && p.equipoId === equipoDestinoId);
    if (!puesto) errorApi("Ese puesto no es de tu equipo.");
    if (puesto.fijo) errorApi(`${puesto.nombre} es un puesto fijo: no se puede cubrir con un préstamo.`);
    if (!puedeHacer(colaborador, puesto)) errorApi(`Esa persona no puede cubrir ${puesto.nombre}.`);
    if (!estaActivo(colaborador)) errorApi("Esa persona ya no está activa.");

    // Fecha y horario: lo mismo que se le exige a cualquier turno (se revisa AL PEDIR, no al aprobar)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha ?? "")) errorApi("La fecha del préstamo no es válida.");
    if (fecha < aFechaISO(new Date())) errorApi("Solo se pueden pedir préstamos de hoy en adelante.");
    try {
      calcularHoras(horaInicio, horaFin);
    } catch (error) {
      errorApi(error.message);
    }
    const fuera = fueraDeHorario(horaInicio, horaFin);
    if (fuera) errorApi(fuera);
    // Ya tiene algo ese día (turno, descanso o ausencia): su líder igual no podría aprobarlo
    if (base.asignaciones.has(claveAsignacion(colaboradorId, fecha))) {
      errorApi("Esa persona ya tiene algo programado ese día.");
    }

    const repetido = base.prestamos.some(
      (p) => p.colaboradorId === colaboradorId && p.fecha === fecha && p.estado === ESTADOS_PRESTAMO.PENDIENTE
    );
    if (repetido) errorApi("Ya hay una solicitud pendiente para esta persona ese día.");

    const prestamo = {
      id: base.siguienteId++,
      colaboradorId,
      fecha,
      equipoOrigenId: colaborador.equipoId,
      equipoDestinoId,
      puestoId,
      horaInicio,
      horaFin,
      estado: ESTADOS_PRESTAMO.PENDIENTE,
      solicitadoPor,
      respondidoPor: null,
    };
    base.prestamos.push(prestamo);
    guardarBase();
    return prestamoConNombres(prestamo);
  },

  /**
   * GET /equipos/{id}/prestamos
   * recibidos: piden a MI personal (yo apruebo o rechazo). enviados: los que pedí yo.
   */
  async listarPrestamos(equipoId) {
    const { prestamos } = datos();
    const recientesPrimero = (a, b) => b.id - a.id;
    return {
      recibidos: prestamos.filter((p) => p.equipoOrigenId === equipoId).sort(recientesPrimero).map(prestamoConNombres),
      enviados: prestamos.filter((p) => p.equipoDestinoId === equipoId).sort(recientesPrimero).map(prestamoConNombres),
    };
  },

  /**
   * PUT /prestamos/{id}. El líder dueño de la persona aprueba o rechaza.
   * Al aprobar se crea el turno en el equipo que lo pidió.
   */
  async responderPrestamo(prestamoId, aprobar, usuarioId) {
    const base = datos();
    const prestamo = base.prestamos.find((p) => p.id === prestamoId);

    if (!prestamo) {
      errorApi("No se encontró la solicitud.");
    }

    if (prestamo.estado !== ESTADOS_PRESTAMO.PENDIENTE) {
      errorApi("Esta solicitud ya fue respondida.");
    }

    if (aprobar) {
      // La persona tiene que seguir activa y en el equipo que la presta.
      const colaborador = base.colaboradores.find(
        (c) => c.id === prestamo.colaboradorId
      );

      if (!colaborador || !estaActivo(colaborador)) {
        errorApi("Esa persona ya no está activa. Rechaza la solicitud.");
      }

      if (colaborador.equipoId !== prestamo.equipoOrigenId) {
        errorApi(
          "Esa persona ya no es de tu equipo (fue trasladada). Rechaza la solicitud."
        );
      }

      // Comprobar que no tenga otra asignación ese día.
      if (
        base.asignaciones.has(
          claveAsignacion(prestamo.colaboradorId, prestamo.fecha)
        )
      ) {
        errorApi(
          "Esa persona ya tiene algo programado ese día. Quítalo primero o rechaza la solicitud."
        );
      }

      // Validar el límite de horas semanales individuales.
      const horasActuales = horasDeLaSemana(
        colaborador.id,
        prestamo.fecha
      );

      const horasPrestamo = calcularHoras(
        prestamo.horaInicio,
        prestamo.horaFin
      );

      const limiteSemanal = colaborador.horasSemanales ?? 42;
      const totalSemanal = horasActuales + horasPrestamo;

      if (totalSemanal > limiteSemanal) {
        errorApi(
          `No se puede aprobar el préstamo. La persona tiene un límite de ${limiteSemanal} horas semanales y quedaría con ${totalSemanal} horas.`
        );
      }

      // Aprobar el préstamo y crear la asignación.
      prestamo.estado = ESTADOS_PRESTAMO.APROBADO;

      base.asignaciones.set(
        claveAsignacion(prestamo.colaboradorId, prestamo.fecha),
        {
          personaId: prestamo.colaboradorId,
          fecha: prestamo.fecha,
          tipo: TIPOS_DIA.TURNO,
          puestoId: prestamo.puestoId,
          horaInicio: prestamo.horaInicio,
          horaFin: prestamo.horaFin,
          tipoAusencia: null,
          equipoId: prestamo.equipoDestinoId,
        }
      );
    } else {
      prestamo.estado = ESTADOS_PRESTAMO.RECHAZADO;
    }

    prestamo.respondidoPor = usuarioId;

    guardarBase();

    return prestamoConNombres(prestamo);
  },
};
