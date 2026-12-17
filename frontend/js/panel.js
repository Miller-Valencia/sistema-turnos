/**
 * Panel lateral con el detalle de un turno:
 * cambiar, buscar reemplazo, marcar ausencia y reglas de la persona.
 */

/* ============================================================
   PANEL DE DETALLE DEL TURNO
   ============================================================ */

/** Abre el panel lateral de un turno */
function abrirPanel(personaId, fechaISO) {
  const turno = asignacionDe(personaId, fechaISO);
  // Se guarda una COPIA del turno: si se marca ausencia, el turno desaparece
  // del calendario, pero hay que seguir sabiendo qué puesto y horario cubrir
  estado.panel = { personaId, fecha: fechaISO, turno: { ...turno }, ausente: false, tipoAusencia: null };

  elementos.panelReemplazo.hidden = true;
  elementos.panelAusencia.hidden = true;
  elementos.panelPrestamo.hidden = true;
  pintarPanel();
  elementos.panel.showModal();
}

/** Llena el panel con lo que hay en estado.panel */
function pintarPanel() {
  const { personaId, fecha, turno, ausente, tipoAusencia } = estado.panel;
  const persona = buscarPersona(personaId);
  const puesto = buscarPuesto(turno.puestoId);
  const jornada = obtenerJornada(turno.horaInicio);
  const horas = horasDe(turno);
  const horario = formatearHorario(turno.horaInicio, turno.horaFin);

  // Encabezado: "Lun 2" y la fecha larga
  const dia = new Date(`${fecha}T00:00`);
  elementos.panelTitulo.textContent = formatearDia(dia, (dia.getDay() + 6) % 7);
  elementos.panelFecha.textContent = formatearFechaLarga(dia);

  pintarPersona(elementos.panelPersona, persona, `${nombreZona(puesto.zonaId)} · ${horasSemana(personaId)} h esta semana`);

  // Tarjeta: el turno, o el aviso de que quedó sin cubrir
  const etiqueta = document.createElement("span");
  etiqueta.className = "panel__tarjeta-etiqueta";
  const nombrePuesto = document.createElement("strong");
  nombrePuesto.className = "panel__tarjeta-puesto";
  const detalle = document.createElement("span");
  detalle.className = "panel__tarjeta-horario";

  if (ausente) {
    elementos.panelTarjeta.className = "panel__tarjeta panel__tarjeta--ausencia";
    etiqueta.textContent = `Ausencia (${nombreTipoAusencia(tipoAusencia)}) · el puesto quedó sin cubrir`;
  } else {
    elementos.panelTarjeta.className = `panel__tarjeta panel__tarjeta--${jornada.toLowerCase()}`;
    etiqueta.textContent = "Turno asignado";
  }
  nombrePuesto.textContent = puesto.nombre;
  detalle.textContent = `${horario} · ${horas} h`;
  elementos.panelTarjeta.replaceChildren(etiqueta, nombrePuesto, detalle);

  // Actividades: vienen con cada puesto (cada equipo tiene las suyas); si no hay, lista vacía
  const actividades = puesto.actividades ?? [];
  if (actividades.length > 0) {
    elementos.panelActividades.replaceChildren(
      ...actividades.map((texto) => {
        const item = document.createElement("li");
        item.textContent = texto;
        return item;
      })
    );
  } else {
    const vacio = document.createElement("li");
    vacio.className = "actividades__vacio";
    vacio.textContent = "Aún no hay actividades registradas para este puesto.";
    elementos.panelActividades.replaceChildren(vacio);
  }
  elementos.panelHorario.textContent = horario;
  elementos.panelJornada.textContent = `${JORNADAS[jornada]} · ${horas} h`;

  // Si ya se marcó la ausencia, lo único que queda por hacer es buscar reemplazo
  elementos.panelAcciones.hidden = ausente;

  pintarReglasPersona(persona);
}

/** Las reglas de la semana, pero solo de esta persona */
function pintarReglasPersona(persona) {
  const avisos = validarSemana({
    asignaciones: [...estado.asignaciones.values()],
    dias: estado.dias,
    personal: [persona],
    puestos: estado.puestos,
  }).filter((aviso) => aviso.regla !== "cobertura"); // la cobertura es de todos, no de la persona

  const titulo = document.createElement("strong");

  if (avisos.length === 0) {
    elementos.panelReglas.className = "panel__reglas";
    titulo.textContent = "Reglas verificadas";
    elementos.panelReglas.replaceChildren(titulo, "Descansos, horas y restricciones en orden esta semana.");
    return;
  }

  elementos.panelReglas.className = "panel__reglas panel__reglas--error";
  titulo.textContent = "Revisa estas reglas";
  const lista = document.createElement("ul");
  for (const aviso of avisos) {
    const item = document.createElement("li");
    item.textContent = aviso.texto.replace(`${persona.nombre}: `, ""); // el nombre ya está arriba
    lista.append(item);
  }
  elementos.panelReglas.replaceChildren(titulo, lista);
}

/** ¿Este turno es "de apoyo"? (otra persona también cubre ese puesto ese día) */
function esDeApoyo(asignacion) {
  return ocupantesDelPuesto(asignacion.puestoId, asignacion.fecha, asignacion.personaId).length > 0;
}

/**
 * Quién puede cubrir el turno del panel:
 * sin restricción para el puesto, sin descanso ni ausencia ese día, y sin pasar la meta de horas.
 * Pueden estar "libres" (nada asignado) o "de apoyo" (moverlos no deja otro puesto vacío).
 */
function buscarCandidatos() {
  const { personaId, fecha, turno } = estado.panel;
  const puesto = buscarPuesto(turno.puestoId);
  const candidatos = [];

  for (const persona of estado.personal) {
    if (persona.id === personaId) continue;
    if (!puedeHacer(persona, puesto)) continue;

    const actual = asignacionDe(persona.id, fecha);
    let situacion;
    if (!actual) situacion = "libre";
    else if (actual.tipo === TIPOS_DIA.TURNO && esDeApoyo(actual)) situacion = "apoyo";
    else continue; // descansa, está ausente, o es el único en su puesto

    // Horas con las que quedaría: se le quita lo que tenía ese día y se le suma este turno
    const horasNuevas = horasSemana(persona.id) - horasDe(actual) + horasDe(turno);
    if (horasNuevas > CONFIG.META_HORAS_SEMANA) continue;

    candidatos.push({ persona, situacion, actual, horasNuevas });
  }

  // Primero los libres; dentro de cada grupo, quien tenga menos horas
  return candidatos.sort(
    (a, b) => (a.situacion === "libre" ? 0 : 1) - (b.situacion === "libre" ? 0 : 1) || a.horasNuevas - b.horasNuevas
  );
}

/** Muestra la lista de posibles reemplazos */
function mostrarReemplazos() {
  const { fecha, turno } = estado.panel;
  const puesto = buscarPuesto(turno.puestoId);
  const candidatos = buscarCandidatos();

  elementos.panelReemplazoAyuda.textContent =
    `Para ${puesto.nombre} el ${formatearFechaLarga(new Date(`${fecha}T00:00`))}: ` +
    `sin restricción, sin descanso ni ausencia ese día y sin pasar ${CONFIG.META_HORAS_SEMANA} h.`;

  if (candidatos.length === 0) {
    const vacio = document.createElement("li");
    vacio.className = "panel__ayuda";
    vacio.textContent = "Nadie disponible cumple las reglas. Puedes asignarlo a mano desde el calendario.";
    elementos.panelCandidatos.replaceChildren(vacio);
  } else {
    elementos.panelCandidatos.replaceChildren(
      ...candidatos.map(({ persona, situacion, actual, horasNuevas }) => {
        const item = document.createElement("li");
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "candidato";
        boton.dataset.personaId = persona.id;

        const texto = document.createElement("span");
        texto.className = "candidato__texto";
        const nombre = document.createElement("strong");
        nombre.textContent = persona.nombre;
        const detalle = document.createElement("span");
        detalle.className = "candidato__detalle";
        detalle.textContent =
          (situacion === "libre" ? "Libre ese día" : `De apoyo en ${buscarPuesto(actual.puestoId).nombre}`) +
          ` · quedaría con ${horasNuevas} h`;
        texto.append(nombre, detalle);

        boton.append(crearAvatar(persona), texto);
        item.append(boton);
        return item;
      })
    );
  }

  elementos.panelReemplazo.hidden = false;
  elementos.panelReemplazo.scrollIntoView({ behavior: "smooth", block: "nearest" });
  mostrarPrestables();
}

/**
 * Personas de OTROS equipos que podrían cubrir el turno (préstamo).
 * Solo cuando la persona del turno está ausente: el puesto quedó vacío y hay que pedir ayuda.
 */
async function mostrarPrestables() {
  const { fecha, turno, ausente } = estado.panel;
  elementos.panelPrestamo.hidden = true;
  if (!ausente) return;

  const prestables = await api.buscarPrestables({
    equipoId: estado.equipo.id, fecha, horas: horasDe(turno), puestoId: turno.puestoId,
  });
  if (!estado.panel) return; // se cerró el panel mientras llegaba la respuesta
  estado.panel.prestables = prestables;

  if (prestables.length === 0) {
    const vacio = document.createElement("li");
    vacio.className = "panel__ayuda";
    // Si el puesto es fijo, decir por qué no hay a quién pedir (no es que nadie esté libre)
    vacio.textContent = buscarPuesto(turno.puestoId)?.fijo
      ? "Es un puesto fijo: no se cubre con préstamos."
      : "Nadie de otros equipos está libre ese día.";
    elementos.panelPrestables.replaceChildren(vacio);
  } else {
    elementos.panelPrestables.replaceChildren(
      ...prestables.map(({ persona, equipoNombre, horasNuevas }) => {
        const item = document.createElement("li");
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "candidato candidato--prestamo";
        boton.dataset.personaId = persona.id;

        const texto = document.createElement("span");
        texto.className = "candidato__texto";
        const nombre = document.createElement("strong");
        nombre.textContent = persona.nombre;
        const detalle = document.createElement("span");
        detalle.className = "candidato__detalle";
        detalle.textContent = `${equipoNombre} · quedaría con ${horasNuevas} h`;
        texto.append(nombre, detalle);

        const pedir = document.createElement("span");
        pedir.className = "candidato__accion";
        pedir.textContent = "Pedir";

        boton.append(crearAvatar(persona), texto, pedir);
        boton.setAttribute("aria-label", `Pedir prestado a ${persona.nombre}, de ${equipoNombre}`);
        item.append(boton);
        return item;
      })
    );
  }
  elementos.panelPrestamo.hidden = false;
}

/** Le pasa el turno a otra persona */
async function elegirReemplazo(candidatoId) {
  const { personaId, fecha, turno, ausente } = estado.panel;
  const original = buscarPersona(personaId);
  const candidato = buscarPersona(candidatoId);
  const puesto = buscarPuesto(turno.puestoId);

  const confirmado = await confirmar({
    titulo: "¿Asignar reemplazo?",
    mensaje:
      `${candidato.nombre} cubrirá ${puesto.nombre} el ${formatearFechaLarga(new Date(`${fecha}T00:00`))} ` +
      `(${formatearHorario(turno.horaInicio, turno.horaFin)}).` +
      (ausente ? "" : `\n${original.nombre} quedará sin asignar ese día.`),
    aceptar: "Asignar",
  });
  if (!confirmado) return;

  try {
    // Mismo puesto y horario, otra persona. Si estaba de apoyo, esto reemplaza su turno de ese día.
    await api.guardarAsignacion({ ...turno, personaId: candidatoId, equipoId: estado.equipo.id });
    if (!ausente) await api.eliminarAsignacion(personaId, fecha, estado.equipo.id);
  } catch (error) {
    await avisar({ titulo: "No se pudo guardar el reemplazo", mensaje: error.message, tipo: "error" });
    return;
  }

  elementos.panel.close();
  await renderizarCalendario();
}

/** Marca la ausencia y deja el panel listo para elegir reemplazo */
/** "Marcar ausencia": muestra la sección para elegir el tipo, en lugar de los botones */
function mostrarFormularioAusencia() {
  const { personaId, fecha, turno } = estado.panel;
  const persona = buscarPersona(personaId);
  const puesto = buscarPuesto(turno.puestoId);

  elementos.panelAusenciaAyuda.textContent =
    `${persona.nombre} no trabajará el ${formatearFechaLarga(new Date(`${fecha}T00:00`))}. ` +
    `${puesto.nombre} quedará sin cubrir y podrás elegir un reemplazo.`;
  elementos.panelTipoAusencia.value = "";
  elementos.panelAusenciaError.textContent = "";

  elementos.panelAcciones.hidden = true;
  elementos.panelReemplazo.hidden = true;
  elementos.panelAusencia.hidden = false;
  elementos.panelTipoAusencia.focus();
}

/** "Cancelar": vuelven los botones de siempre */
function cancelarAusencia() {
  elementos.panelAusencia.hidden = true;
  elementos.panelAcciones.hidden = false;
}

/** "Marcar ausencia" (el botón rojo): guarda la ausencia con su tipo y deja elegir reemplazo */
async function marcarAusencia() {
  const { personaId, fecha } = estado.panel;
  const tipoAusencia = elementos.panelTipoAusencia.value;
  if (!tipoAusencia) {
    elementos.panelAusenciaError.textContent = "Selecciona el tipo de ausencia.";
    elementos.panelTipoAusencia.focus();
    return;
  }

  try {
    await api.guardarAsignacion({
      personaId,
      fecha,
      tipo: TIPOS_DIA.AUSENCIA,
      puestoId: null,
      horaInicio: null,
      horaFin: null,
      tipoAusencia,
      equipoId: estado.equipo.id,
    });
  } catch (error) {
    await avisar({ titulo: "No se pudo marcar la ausencia", mensaje: error.message, tipo: "error" });
    return;
  }

  elementos.panelAusencia.hidden = true;
  estado.panel.tipoAusencia = tipoAusencia;
  estado.panel.ausente = true;
  await renderizarCalendario(); // el calendario de fondo ya muestra la ausencia
  pintarPanel();
  mostrarReemplazos();
}

/** "Cambiar puesto u horario": cierra el panel y abre el formulario de siempre */
function cambiarDesdePanel() {
  const { personaId, fecha } = estado.panel;
  elementos.panel.close();
  abrirFormulario(personaId, fecha);
}
