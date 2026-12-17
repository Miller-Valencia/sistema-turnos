/**
 * Formulario para asignar o editar un día: turno, descanso o ausencia.
 */

/* ============================================================
   FORMULARIO DE TURNO
   ============================================================ */

/**
 * Llena la lista de puestos del equipo que se está viendo, agrupados por zona (<optgroup>).
 * Se vuelve a llamar cada vez que se cambia de equipo.
 */
function llenarPuestos() {
  // Se deja solo la primera opción ("Selecciona un puesto…") y se quitan los grupos del equipo anterior
  elementos.campoPuesto.replaceChildren(elementos.campoPuesto.options[0]);

  for (const zona of estado.zonas) {
    const grupo = document.createElement("optgroup");
    grupo.label = zona.nombre;

    const puestosDeZona = estado.puestos.filter((puesto) => puesto.zonaId === zona.id);
    for (const puesto of puestosDeZona) {
      const opcion = document.createElement("option");
      opcion.value = puesto.id;
      opcion.textContent = puesto.nombre;
      grupo.append(opcion);
    }

    elementos.campoPuesto.append(grupo);
  }
}

/** Llena un selector con los tipos de ausencia (lo usan el formulario y el panel) */
function llenarTiposAusencia(selector) {
  for (const tipo of TIPOS_AUSENCIA) {
    const opcion = document.createElement("option");
    opcion.value = tipo.id;
    opcion.textContent = tipo.nombre;
    selector.append(opcion);
  }
}

/** Devuelve el tipo de día marcado: "TURNO", "DESCANSO" o "AUSENCIA" */
function tipoSeleccionado() {
  return elementos.formulario.elements.tipo.value;
}

/**
 * Muestra un error en el formulario.
 * "origen" dice de qué campo viene ("puesto", "horas"...) para luego borrar solo ese.
 */
function mostrarError(mensaje, origen) {
  elementos.mensajeError.textContent = mensaje;
  elementos.mensajeError.dataset.origen = origen;
}

/** Borra el error, pero solo si viene del origen indicado (sin origen: borra cualquiera) */
function limpiarError(origen) {
  if (origen && elementos.mensajeError.dataset.origen !== origen) return;
  elementos.mensajeError.textContent = "";
  delete elementos.mensajeError.dataset.origen;
}

/** Muestra u oculta los campos según el tipo de día: puesto y horas (turno) o tipo de ausencia */
function actualizarCamposSegunTipo() {
  const tipo = tipoSeleccionado();
  elementos.camposTurno.hidden = tipo !== TIPOS_DIA.TURNO;
  elementos.camposAusencia.hidden = tipo !== TIPOS_DIA.AUSENCIA;

  limpiarError(); // Al cambiar de tipo, los errores del tipo anterior ya no aplican
  if (tipo === TIPOS_DIA.TURNO) {
    actualizarHoras(); // Al volver a "Turno", revisa otra vez las horas que ya estaban escritas
  }
}

/** Con la entrada y la salida muestra las horas y el resumen mientras se escribe (horario-turno.js) */
function actualizarHoras() {
  const inicio = elementos.campoInicio.value;
  const fin = elementos.campoFin.value;
  marcarHorarioRapido(elementos.horariosRapidos, inicio, fin);

  // Lo que impide guardar (salida antes de la entrada, fuera de 6:00 a.m.–9:00 p.m.) se avisa ya.
  // Un turno que no es de 8 ni 9 h sí se puede guardar: el resumen lo muestra en ámbar
  const { problema } = pintarResumenHorario(elementos.campoHoras, inicio, fin);
  if (problema) mostrarError(problema, "horas");
  else limpiarError("horas"); // Solo borra errores de horas, no p. ej. "Selecciona un puesto"
}

/** "Horarios de siempre": los del equipo (cada líder los define en "Personal y puestos") */
function llenarHorariosRapidos() {
  pintarHorariosRapidos(elementos.horariosRapidos, estado.equipo.horarios);
}

/** Toque en un horario de siempre: llena la entrada y la salida */
function elegirHorarioRapido(boton) {
  elementos.campoInicio.value = boton.dataset.inicio;
  elementos.campoFin.value = boton.dataset.fin;
  actualizarHoras();
}

/**
 * Abre el formulario para una persona y un día.
 * Si ya tiene una asignación, la carga en los campos para editarla.
 */
function abrirFormulario(personaId, fechaISO) {
  const persona = buscarPersona(personaId);
  const fecha = new Date(`${fechaISO}T00:00`);
  const existente = estado.asignaciones.get(claveAsignacion(personaId, fechaISO));

  estado.celdaActiva = { personaId, fecha: fechaISO };

  elementos.formulario.reset();
  limpiarError();
  llenarHorariosRapidos();

  // El apoyo solo tiene turnos (reset() ya dejó marcado "Turno") y pide el nombre de quien viene
  const apoyo = esApoyo(persona);
  elementos.grupoTipoDia.hidden = apoyo;
  elementos.camposApoyo.hidden = !apoyo;
  elementos.campoNombreApoyo.value = existente?.nombreApoyo ?? "";

  if (existente) {
    elementos.formulario.elements.tipo.value = existente.tipo;
    if (existente.tipo === TIPOS_DIA.TURNO) {
      elementos.campoPuesto.value = existente.puestoId;
      elementos.campoInicio.value = existente.horaInicio;
      elementos.campoFin.value = existente.horaFin;
    }
    if (existente.tipo === TIPOS_DIA.AUSENCIA) {
      elementos.campoTipoAusencia.value = existente.tipoAusencia ?? "";
    }
  }

  actualizarCamposSegunTipo();
  actualizarHoras();

  elementos.titulo.textContent = apoyo
    ? (existente ? "Editar apoyo" : "Programar apoyo")
    : (existente ? "Editar turno" : "Asignar turno");
  elementos.botonEliminar.hidden = !existente; // "Quitar" solo si hay algo que quitar
  elementos.subtitulo.textContent = `${persona.nombre} · ${formatearFechaLarga(fecha)}`;
  elementos.dialogo.showModal();
}

/** Cierra el formulario */
function cerrarFormulario() {
  elementos.dialogo.close();
}

/**
 * Revisa los datos del formulario.
 * Devuelve { mensaje, origen } si hay un error, o null si todo está bien.
 */
function validarFormulario() {
  const tipo = tipoSeleccionado();
  if (tipo === TIPOS_DIA.AUSENCIA && !elementos.campoTipoAusencia.value) {
    return { mensaje: "Selecciona el tipo de ausencia.", origen: "tipoAusencia" };
  }
  if (tipo !== TIPOS_DIA.TURNO) {
    return null; // Descanso no necesita más datos; ausencia, solo el tipo
  }

  if (!elementos.campoPuesto.value) {
    return { mensaje: "Selecciona un puesto.", origen: "puesto" };
  }
  if (!elementos.campoInicio.value || !elementos.campoFin.value) {
    return { mensaje: "Toca un horario de siempre, o escribe la entrada y la salida.", origen: "horas" };
  }

  try {
    calcularHoras(elementos.campoInicio.value, elementos.campoFin.value);
  } catch (error) {
    return { mensaje: error.message, origen: "horas" };
  }

  // Solo bloquea salirse del horario de Comfama. Que no sea de 8 ni 9 h (p. ej. 10 h u 8.5 h)
  // NO bloquea: queda como aviso en "Reglas de la semana"
  const problema = fueraDeHorario(elementos.campoInicio.value, elementos.campoFin.value);
  if (problema) return { mensaje: problema, origen: "horas" };

  // Restricciones: la misma regla que usa el generador (puedeHacer en generador.js)
  const persona = buscarPersona(estado.celdaActiva.personaId);
  const puesto = buscarPuesto(Number(elementos.campoPuesto.value));
  if (!puedeHacer(persona, puesto)) {
    return { mensaje: `${persona.nombre} tiene restricción para ${puesto.nombre}. Elige otro puesto.`, origen: "puesto" };
  }

  return null;
}

/**
 * Si otra persona ya tiene ese puesto ese día, avisa quién es y pregunta si el líder autoriza
 * poner a alguien más. Devuelve true si se puede guardar (puesto libre o autorizado).
 */
async function autorizarPuestoOcupado(asignacion) {
  const { personaId, fecha, puestoId } = asignacion;

  // Si la persona ya tenía este mismo puesto (solo cambia el horario), ya se había autorizado
  const anterior = asignacionDe(personaId, fecha);
  if (anterior?.tipo === TIPOS_DIA.TURNO && anterior.puestoId === puestoId) return true;

  const ocupantes = ocupantesDelPuesto(puestoId, fecha, personaId);
  if (ocupantes.length === 0) return true;

  const persona = buscarPersona(personaId);
  const puesto = buscarPuesto(puestoId);
  // "Ana Pérez (6:00 a.m.–2:30 p.m.)", uno por línea
  const quienes = ocupantes
    .map((turno) => {
      const nombre = buscarPersona(turno.personaId).nombre;
      return `• ${nombre} (${formatearHorario(turno.horaInicio, turno.horaFin)})`;
    })
    .join("\n");

  return confirmar({
    titulo: "Este puesto ya está cubierto",
    mensaje:
      `${puesto.nombre} ya lo tiene el ${formatearFechaLarga(new Date(`${fecha}T00:00`))}:\n${quienes}\n\n` +
      `¿El líder autoriza poner también a ${persona.nombre} en este puesto?`,
    aceptar: "Sí, autorizo",
    cancelar: "No, elegir otro puesto",
  });
}

/** Se ejecuta al presionar "Guardar" */
async function manejarEnvio(evento) {
  evento.preventDefault();

  const error = validarFormulario();
  if (error) {
    mostrarError(error.mensaje, error.origen);
    return;
  }

  const tipo = tipoSeleccionado();
  const asignacion = {
    personaId: estado.celdaActiva.personaId,
    fecha: estado.celdaActiva.fecha,
    tipo,
    puestoId: tipo === TIPOS_DIA.TURNO ? Number(elementos.campoPuesto.value) : null,
    horaInicio: tipo === TIPOS_DIA.TURNO ? elementos.campoInicio.value : null,
    horaFin: tipo === TIPOS_DIA.TURNO ? elementos.campoFin.value : null,
    tipoAusencia: tipo === TIPOS_DIA.AUSENCIA ? elementos.campoTipoAusencia.value : null,
    equipoId: estado.equipo.id, // la asignación es del equipo que la programa
  };
  // Apoyo: quién vino ese día (la api lo ignora si no es el cupo de apoyo)
  if (esApoyo(buscarPersona(asignacion.personaId))) {
    asignacion.nombreApoyo = elementos.campoNombreApoyo.value.trim();
  }

  // Si el puesto ya tiene a alguien ese día, el líder tiene que autorizarlo
  if (tipo === TIPOS_DIA.TURNO && !(await autorizarPuestoOcupado(asignacion))) {
    mostrarError(`${buscarPuesto(asignacion.puestoId).nombre} ya está cubierto ese día. Elige otro puesto.`, "puesto");
    return;
  }

  try {
    await api.guardarAsignacion(asignacion);
  } catch (error) {
    mostrarError(`No se pudo guardar: ${error.message}`, "servidor");
    return; // El diálogo queda abierto para intentar de nuevo
  }

  cerrarFormulario();
  await renderizarCalendario();
}

/** Se ejecuta al presionar "Quitar": la celda vuelve a "Sin asignar" */
async function manejarEliminar() {
  const { personaId, fecha } = estado.celdaActiva;

  try {
    await api.eliminarAsignacion(personaId, fecha, estado.equipo.id);
  } catch (error) {
    mostrarError(`No se pudo quitar: ${error.message}`, "servidor");
    return;
  }

  cerrarFormulario();
  await renderizarCalendario();
}
