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

/** ¿La persona sigue trabajando? (los datos viejos no traen el campo: cuentan como activos) */
function estaActivo(colaborador) {
  return colaborador.activo !== false;
}

/** Ids del personal ACTUAL (y activo) de un equipo */
function miembrosDe(equipoId) {
  return new Set(datos().colaboradores.filter((c) => c.equipoId === equipoId && estaActivo(c)).map((c) => c.id));
}

/* ---------- Validaciones (el backend hará las mismas) ---------- */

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
function validarColaborador(equipoId, { nombre, correo, puestosPermitidos, puestosNoPermitidos }, exceptoId) {
  const nombreLimpio = nombre?.trim().replace(/\s+/g, " ");
  if (!nombreLimpio) errorApi("Escribe el nombre completo.");
  const correoLimpio = correo?.trim() ?? "";
  if (correoLimpio && !FORMATO_CORREO.test(correoLimpio)) errorApi("El correo no tiene un formato válido.");
  if (correoLimpio && correoEnUso(correoLimpio, exceptoId)) errorApi("Ese correo ya lo usa otra persona.");

  const permitidos = puestosPermitidos ?? [];
  const noPermitidos = puestosNoPermitidos ?? [];
  if (permitidos.length > 0 && noPermitidos.length > 0) {
    errorApi("Elige un solo tipo de restricción: los que NO puede o los que SOLO puede hacer.");
  }
  const delEquipo = new Set(datos().puestos.filter((p) => p.equipoId === equipoId).map((p) => p.id));
  if ([...permitidos, ...noPermitidos].some((id) => !delEquipo.has(id))) errorApi("Hay un puesto que no es de este equipo.");

  const limpio = { nombre: nombreLimpio, correo: correoLimpio || null };
  if (permitidos.length > 0) limpio.puestosPermitidos = [...permitidos];
  if (noPermitidos.length > 0) limpio.puestosNoPermitidos = [...noPermitidos];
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
 * Al aprobar: aplica la solicitud al calendario (queda "sin publicar" hasta que el líder publique).
 * Antes de cambiar nada revisa que el día siga como cuando se pidió.
 */
function aplicarSolicitud(solicitud) {
  const { tipo, solicitanteId, fecha, equipoId } = solicitud;
  const actual = asignacionReal(solicitanteId, fecha);
  const sigueConTurno = actual?.tipo === TIPOS_DIA.TURNO && actual.equipoId === equipoId;

  if (tipo === TIPOS_SOLICITUD.CAMBIO_HORARIO) {
    if (!sigueConTurno) errorApi("Ese día ya no tiene turno: el calendario cambió después de la solicitud.");
    actual.horaInicio = solicitud.horaInicio;
    actual.horaFin = solicitud.horaFin;
  } else if (tipo === TIPOS_SOLICITUD.DIA_LIBRE) {
    if (!sigueConTurno) errorApi("Ese día ya no tiene turno: el calendario cambió después de la solicitud.");
    ponerAsignacion(solicitanteId, fecha, equipoId, { tipo: TIPOS_DIA.DESCANSO });
  } else if (tipo === TIPOS_SOLICITUD.AUSENCIA) {
    ponerAsignacion(solicitanteId, fecha, equipoId, { tipo: TIPOS_DIA.AUSENCIA, tipoAusencia: solicitud.tipoAusencia });
  } else {
    // INTERCAMBIO: en cada día, cada uno se queda con lo que tenía el otro
    const companeroId = solicitud.companeroId;
    for (const dia of [...new Set([fecha, solicitud.fechaCompanero])]) {
      const mio = asignacionReal(solicitanteId, dia);
      const suyo = asignacionReal(companeroId, dia);
      datos().asignaciones.delete(claveAsignacion(solicitanteId, dia));
      datos().asignaciones.delete(claveAsignacion(companeroId, dia));
      if (suyo) ponerAsignacion(solicitanteId, dia, suyo.equipoId, { ...suyo });
      if (mio) ponerAsignacion(companeroId, dia, mio.equipoId, { ...mio });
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
    const conCorreo = colaboradores.filter((c) => c.correo && estaActivo(c)).slice(0, 2);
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
      cantidadPersonal: colaboradores.filter((c) => c.equipoId === equipo.id && estaActivo(c)).length,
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
    if (base.usuarios.some((u) => u.correo.toLowerCase() === liderCorreo.trim().toLowerCase())) {
      errorApi(`El correo ${liderCorreo.trim()} ya tiene usuario.`);
    }

    const equipoId = base.siguienteId++;
    const liderId = base.siguienteId++;
    base.usuarios.push({ id: liderId, nombre: liderNombre.trim(), correo: liderCorreo.trim(), rol: ROLES.LIDER, equipoId });
    base.equipos.push({ id: equipoId, nombre: nombre.trim(), liderId });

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
      (c) => (equipoId === undefined || c.equipoId === equipoId) && (incluirInactivos || estaActivo(c))
    );
    return copiar(lista);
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
    const colaborador = { id: base.siguienteId++, equipoId, activo: true, ...limpio };
    base.colaboradores.push(colaborador);
    guardarBase();
    return copiar(colaborador);
  },

  /** PUT /colaboradores/{id}. Cambia nombre, correo y restricciones */
  async actualizarColaborador(colaboradorId, datosPersona) {
    const colaborador = datos().colaboradores.find((c) => c.id === colaboradorId);
    if (!colaborador) errorApi("No se encontró a esa persona.");
    const limpio = validarColaborador(colaborador.equipoId, datosPersona, colaboradorId);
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
    const colaborador = datos().colaboradores.find((c) => c.id === colaboradorId);
    if (!colaborador) errorApi("No se encontró a esa persona.");
    if (!activo) {
      const hoy = aFechaISO(new Date());
      const pendientes = [...datos().asignaciones.values()].filter((a) => a.personaId === colaboradorId && a.fecha >= hoy);
      if (pendientes.length > 0) {
        errorApi(`Tiene ${pendientes.length} día(s) programado(s) de hoy en adelante. Quítalos del calendario primero.`);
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
    if (colaborador.equipoId === equipoDestinoId) errorApi("Esa persona ya está en ese equipo.");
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
    if (!equipoId) errorApi("Falta el equipo de la asignación.");

    // Lo que ya tenga ese día en OTRO equipo no se puede pisar desde aquí
    const actual = datos().asignaciones.get(claveAsignacion(personaId, fecha));
    if (actual && actual.equipoId !== equipoId) {
      errorApi("Ese día esta persona ya está programada en otro equipo.");
    }
    // Alguien desactivado no se programa (sus días viejos sí se conservan)
    const colaborador = datos().colaboradores.find((c) => c.id === personaId);
    if (colaborador && !estaActivo(colaborador)) {
      errorApi("Esta persona está desactivada. Reactívala en \"Personal y puestos\" para programarla.");
    }
    // Solo se programa al propio personal, o a alguien de otro equipo con préstamo aprobado
    if (!miembrosDe(equipoId).has(personaId) && !tienePrestamoAprobado(personaId, fecha, equipoId)) {
      errorApi("Esta persona no es de tu equipo. Pídela prestada a su líder.");
    }

    const guardada = copiar(asignacion);
    datos().asignaciones.set(claveAsignacion(personaId, fecha), guardada);
    guardarBase();
    return copiar(guardada);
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
    if (asignaciones.length === 0) errorApi("La semana está vacía: no hay nada que publicar.");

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
    if (!publicacion) return { publicada: false, publicadaEn: null, zonas, puestos, dias: [] };

    const nombreDe = (personaId) => base.colaboradores.find((c) => c.id === personaId)?.nombre ?? "—";
    const persona = (a) => ({ personaId: a.personaId, nombre: nombreDe(a.personaId), esTuyo: a.personaId === colaboradorId });
    const fechas = obtenerDiasSemana(new Date(`${lunes}T00:00`)).map(aFechaISO);

    return {
      publicada: true,
      publicadaEn: publicacion.publicadaEn,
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
      const problema = fueraDeHorario(horaInicio, horaFin) ?? duracionNoPermitida(horaInicio, horaFin);
      if (problema) errorApi(problema);
      if (horaInicio === mia.horaInicio && horaFin === mia.horaFin) errorApi("Es el mismo horario que ya tienes.");
      Object.assign(solicitud, { horaInicio, horaFin });
    }
    if (tipo === TIPOS_SOLICITUD.AUSENCIA) {
      if (!TIPOS_AUSENCIA.some((t) => t.id === tipoAusencia)) errorApi("Elige el tipo de ausencia.");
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
  async buscarPrestables({ equipoId, fecha, horas }) {
    const { colaboradores, equipos, asignaciones } = datos();
    return colaboradores
      .filter((c) => c.equipoId !== equipoId && estaActivo(c))
      .filter((c) => !c.puestosPermitidos) // quien tiene puesto fijo (líder, aprendiz) no se presta
      .filter((c) => !asignaciones.has(claveAsignacion(c.id, fecha)))
      .map((c) => ({
        persona: copiar(c),
        equipoNombre: equipos.find((e) => e.id === c.equipoId).nombre,
        horasNuevas: horasDeLaSemana(c.id, fecha) + horas,
      }))
      .filter((candidato) => candidato.horasNuevas <= CONFIG.META_HORAS_SEMANA)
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
    if (colaborador.equipoId === equipoDestinoId) errorApi("Esa persona ya es de tu equipo.");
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
    if (!prestamo) errorApi("No se encontró la solicitud.");
    if (prestamo.estado !== ESTADOS_PRESTAMO.PENDIENTE) errorApi("Esta solicitud ya fue respondida.");

    if (aprobar) {
      if (base.asignaciones.has(claveAsignacion(prestamo.colaboradorId, prestamo.fecha))) {
        errorApi("Esa persona ya tiene algo programado ese día. Quítalo primero o rechaza la solicitud.");
      }
      prestamo.estado = ESTADOS_PRESTAMO.APROBADO;
      base.asignaciones.set(claveAsignacion(prestamo.colaboradorId, prestamo.fecha), {
        personaId: prestamo.colaboradorId,
        fecha: prestamo.fecha,
        tipo: TIPOS_DIA.TURNO,
        puestoId: prestamo.puestoId,
        horaInicio: prestamo.horaInicio,
        horaFin: prestamo.horaFin,
        tipoAusencia: null,
        equipoId: prestamo.equipoDestinoId,
      });
    } else {
      prestamo.estado = ESTADOS_PRESTAMO.RECHAZADO;
    }
    prestamo.respondidoPor = usuarioId;
    guardarBase();
    return prestamoConNombres(prestamo);
  },
};
