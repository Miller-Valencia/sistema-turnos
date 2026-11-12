/**
 * Cálculos sobre la semana visible: horas, puestos sin cubrir, iniciales...
 * No tocan la pantalla: solo leen "estado" y devuelven un resultado.
 * Todo es del equipo que se está viendo (estado.equipo).
 */

/* EQUIPO
   Quién y qué pertenece al equipo que se está viendo. */

/** El nombre de un equipo por su id */
function nombreEquipo(equipoId) {
  return estado.equipos.find((equipo) => equipo.id === equipoId)?.nombre ?? "otro equipo";
}

/** ¿Esta asignación es de OTRO equipo? (la persona está prestada o se trasladó) */
function esDeOtroEquipo(asignacion) {
  return asignacion.equipoId !== estado.equipo.id;
}

/** Las filas del calendario: el personal del equipo y, al final, las visitas de la semana */
function filasDelEquipo() {
  return [...estado.personal, ...estado.visitantes];
}

/** Busca a una persona entre el personal del equipo y las visitas de la semana */
function buscarPersona(personaId) {
  return filasDelEquipo().find((persona) => persona.id === personaId);
}

/**
 * ¿Está en el calendario solo por turnos viejos o prestados?
 * Es de otro equipo (préstamo o traslado) o ya fue desactivada: no se puede programar de nuevo.
 */
function esVisitante(persona) {
  return persona.equipoId !== estado.equipo.id || persona.activo === false;
}

/** Texto corto de por qué una visita está en el calendario: "De Jardinería" / "Desactivada" */
function motivoVisita(persona) {
  return persona.activo === false ? "Desactivada" : `De ${nombreEquipo(persona.equipoId)}`;
}

/* CÁLCULOS DE LA SEMANA
   Funciones pequeñas que responden una pregunta cada una. */

/** Busca un puesto del equipo por su id */
function buscarPuesto(puestoId) {
  return estado.puestos.find((puesto) => puesto.id === puestoId);
}

/** "Zona CAT", "Zona 1 y 2" (no repite "Zona" si el nombre ya empieza así) */
function nombreZona(zonaId) {
  const { nombre } = estado.zonas.find((zona) => zona.id === zonaId);
  return nombre.startsWith("Zona") ? nombre : `Zona ${nombre}`;
}

/** La asignación de una persona en un día, o undefined si no tiene */
function asignacionDe(personaId, fechaISO) {
  return estado.asignaciones.get(claveAsignacion(personaId, fechaISO));
}

/** Horas que suma una asignación: solo los turnos cuentan */
function horasDe(asignacion) {
  if (!asignacion || asignacion.tipo !== TIPOS_DIA.TURNO) return 0;
  return calcularHoras(asignacion.horaInicio, asignacion.horaFin);
}

/** Horas trabajadas por una persona en la semana visible (sumando lo que haga en otros equipos) */
function horasSemana(personaId) {
  return estado.dias.reduce((total, fecha) => total + horasDe(asignacionDe(personaId, aFechaISO(fecha))), 0);
}

/** Los turnos DEL EQUIPO en la semana visible (sin descansos, ausencias ni turnos en otros equipos) */
function turnosSemana() {
  return [...estado.asignaciones.values()].filter(
    (asignacion) => asignacion.tipo === TIPOS_DIA.TURNO && !esDeOtroEquipo(asignacion)
  );
}

/**
 * Los turnos de OTRAS personas en ese puesto ese día.
 * Sirve para saber si un puesto ya está ocupado antes de asignar a alguien más.
 */
function ocupantesDelPuesto(puestoId, fechaISO, personaId) {
  return turnosSemana().filter(
    (turno) => turno.fecha === fechaISO && turno.puestoId === puestoId && turno.personaId !== personaId
  );
}

/** Los puestos que no tienen a nadie con turno ese día (la lista completa) */
function puestosLibres(fechaISO) {
  const cubiertos = new Set(
    turnosSemana()
      .filter((turno) => turno.fecha === fechaISO)
      .map((turno) => turno.puestoId)
  );
  return puestosACubrir(estado.puestos).filter((puesto) => !cubiertos.has(puesto.id));
}

/** Cuántos puestos no tienen a nadie con turno ese día */
function puestosSinCubrir(fechaISO) {
  return puestosLibres(fechaISO).length;
}

/** ¿La persona tiene al menos un turno de esa jornada en la semana? (para los filtros) */
function trabajaEnJornada(personaId, jornada) {
  return turnosSemana().some(
    (turno) => turno.personaId === personaId && obtenerJornada(turno.horaInicio) === jornada
  );
}

/** Hoy si está en la semana visible; si no, el lunes. Es el día que muestra "Hoy: …" */
function diaDeReferencia() {
  const hoy = aFechaISO(new Date());
  const estaEnLaSemana = estado.dias.some((fecha) => aFechaISO(fecha) === hoy);
  return { fechaISO: estaEnLaSemana ? hoy : aFechaISO(estado.dias[0]), esHoy: estaEnLaSemana };
}

/** "Ana Pérez Gómez" -> "AP" (primer nombre + primer apellido) */
function obtenerIniciales(nombre) {
  const palabras = nombre.trim().split(/\s+/);
  // Con 4 o más palabras suele ser "Nombre Nombre Apellido Apellido"
  const apellido = palabras.length >= 4 ? palabras[2] : palabras[1] ?? "";
  return (palabras[0][0] + (apellido[0] ?? "")).toUpperCase();
}

/**
 * Nombre de un tipo de ausencia a partir de su id: "INCAPACIDAD" -> "Incapacidad".
 * Las ausencias anteriores a esta opción no tienen tipo: devuelve "sin tipo".
 */
function nombreTipoAusencia(id) {
  return TIPOS_AUSENCIA.find((tipo) => tipo.id === id)?.nombre ?? "sin tipo";
}

/** Texto corto de lo que hace una persona un día: puesto, "descanso", "ausencia · Incapacidad"... */
function describirDia(asignacion) {
  if (!asignacion) return "sin asignar";
  if (esDeOtroEquipo(asignacion)) return `en ${nombreEquipo(asignacion.equipoId)}`;
  if (asignacion.tipo === TIPOS_DIA.TURNO) return buscarPuesto(asignacion.puestoId).nombre;
  if (asignacion.tipo === TIPOS_DIA.DESCANSO) return "descanso";
  return `ausencia · ${nombreTipoAusencia(asignacion.tipoAusencia)}`;
}
