/**
 * Calendario: tabla de turnos, contadores, resumen, reglas, filtros y cambio de semana.
 */

/* CALENDARIO */

/** Llena el botón con el contenido de una asignación (turno, descanso o ausencia) */
function pintarAsignacion(boton, asignacion) {
  const titulo = document.createElement("strong");
  titulo.className = "turno__puesto";

  // De otro equipo (prestada o trasladada): solo se muestra; la cambia el líder de ese equipo
  if (esDeOtroEquipo(asignacion)) {
    boton.className = "turno turno--externo";
    if (estado.filtro !== "TODOS") boton.classList.add("turno--atenuado");
    titulo.textContent = `En ${nombreEquipo(asignacion.equipoId)}`;
    const detalle = document.createElement("span");
    detalle.className = "turno__hora";
    detalle.textContent =
      asignacion.tipo === TIPOS_DIA.TURNO
        ? formatearHorario(asignacion.horaInicio, asignacion.horaFin)
        : asignacion.tipo === TIPOS_DIA.DESCANSO ? "Descanso" : "Ausencia";
    boton.append(titulo, detalle);
    boton.title = `${titulo.textContent} · ${detalle.textContent}`;
    return `${boton.title}. Solo el líder de ese equipo lo puede cambiar`;
  }

  if (asignacion.tipo === TIPOS_DIA.TURNO) {
    const jornada = obtenerJornada(asignacion.horaInicio); // "AM", "DIA" o "PM"
    boton.className = `turno turno--${jornada.toLowerCase()}`;
    // Con un filtro activo, se apagan los turnos de otras jornadas
    if (estado.filtro !== "TODOS" && estado.filtro !== jornada) {
      boton.classList.add("turno--atenuado");
    }
    titulo.textContent = buscarPuesto(asignacion.puestoId).nombre;

    const hora = document.createElement("span");
    hora.className = "turno__hora";
    const horas = calcularHoras(asignacion.horaInicio, asignacion.horaFin);
    hora.textContent = `${formatearHorario(asignacion.horaInicio, asignacion.horaFin)} · ${horas} h`;
    boton.title = `${titulo.textContent} · ${hora.textContent}`; // nombre completo al pasar el mouse

    boton.append(titulo, hora);

    // Apoyo: debajo, quién vino ese día (si el líder lo escribió)
    if (asignacion.nombreApoyo) {
      const quien = document.createElement("span");
      quien.className = "turno__hora";
      quien.textContent = asignacion.nombreApoyo;
      boton.append(quien);
      boton.title += ` · ${asignacion.nombreApoyo}`;
    }
    return `${titulo.textContent}, de ${formatearHora(asignacion.horaInicio)} a ${formatearHora(asignacion.horaFin)}` +
      (asignacion.nombreApoyo ? `, vino ${asignacion.nombreApoyo}` : "");
  }

  // Descanso: solo la palabra. Ausencia: la palabra y, debajo, su tipo
  const esDescanso = asignacion.tipo === TIPOS_DIA.DESCANSO;
  boton.className = esDescanso ? "turno turno--descanso" : "turno turno--ausencia";
  if (estado.filtro !== "TODOS") boton.classList.add("turno--atenuado");
  titulo.textContent = esDescanso ? "Descanso" : "Ausencia";
  boton.append(titulo);
  if (esDescanso) return titulo.textContent;

  const tipo = document.createElement("span");
  tipo.className = "turno__hora";
  tipo.textContent = nombreTipoAusencia(asignacion.tipoAusencia);
  boton.append(tipo);
  boton.title = `Ausencia · ${tipo.textContent}`;
  return boton.title;
}

/**
 * Crea la celda de una persona en un día.
 * Siempre es un botón (para poder hacer clic): "Sin asignar" o la asignación que ya tiene.
 */
function crearCelda(persona, fecha) {
  const fechaISO = aFechaISO(fecha);
  const asignacion = asignacionDe(persona.id, fechaISO);

  const celda = document.createElement("td");

  // Persona de otro equipo sin nada aquí ese día: no se puede programar (solo con un préstamo aprobado)
  if (esVisitante(persona) && !asignacion) {
    const bloqueada = document.createElement("span");
    bloqueada.className = "celda-bloqueada";
    bloqueada.textContent = "—";
    bloqueada.title =
      persona.activo === false
        ? "Desactivada: ya no se puede programar"
        : `Es de ${nombreEquipo(persona.equipoId)}: solo trabaja aquí con un préstamo aprobado`;
    celda.append(bloqueada);
    return celda;
  }

  const boton = document.createElement("button");
  boton.type = "button";
  boton.dataset.personaId = persona.id;
  boton.dataset.fecha = fechaISO;

  const cuando = `${persona.nombre} el ${formatearFechaLarga(fecha)}`;
  if (asignacion) {
    const descripcion = pintarAsignacion(boton, asignacion);
    // Un turno abre el panel de detalle; descanso y ausencia, el formulario
    const accion = esDeOtroEquipo(asignacion) ? "Día de" : asignacion.tipo === TIPOS_DIA.TURNO ? "Ver turno de" : "Editar";
    boton.setAttribute("aria-label", `${accion} ${cuando}: ${descripcion}`);
  } else {
    boton.className = "celda-vacia";
    boton.textContent = "Sin asignar";
    boton.setAttribute("aria-label", `Asignar turno a ${cuando}`);
  }

  celda.append(boton);
  return celda;
}

/** Dibuja la fila de arriba: Persona, y cada día con su etiqueta "Faltan N" o "Completo" */
function renderizarEncabezado() {
  const columnaPersona = document.createElement("th");
  columnaPersona.scope = "col";
  columnaPersona.textContent = "Persona";
  const ayuda = document.createElement("span");
  ayuda.className = "tabla-turnos__subtitulo";
  ayuda.textContent = "Toca una celda para asignar";
  columnaPersona.append(ayuda);

  const columnasDias = estado.dias.map((fecha, indice) => {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = formatearDia(fecha, indice);

    const faltan = puestosSinCubrir(aFechaISO(fecha));
    const etiqueta = document.createElement("span");
    etiqueta.className = faltan > 0 ? "etiqueta etiqueta--faltan" : "etiqueta etiqueta--completo";
    etiqueta.textContent = faltan > 0 ? `Faltan ${faltan}` : "Completo";
    etiqueta.title = faltan > 0 ? `${faltan} de ${puestosACubrir(estado.puestos).length} puestos sin cubrir` : "Todos los puestos cubiertos";

    th.append(document.createElement("br"), etiqueta);
    return th;
  });

  elementos.encabezado.replaceChildren(columnaPersona, ...columnasDias);
}

/** Círculo con las iniciales; el color sale del id (4 colores que se van repitiendo) */
function crearAvatar(persona) {
  const avatar = document.createElement("span");
  avatar.className = `avatar avatar--${persona.id % 4}`;
  avatar.textContent = obtenerIniciales(persona.nombre);
  avatar.setAttribute("aria-hidden", "true"); // el nombre ya se lee al lado
  return avatar;
}

/** Llena un contenedor .persona con avatar, nombre y una línea de detalle */
function pintarPersona(contenedor, persona, textoDetalle) {
  const texto = document.createElement("div");
  texto.className = "persona__texto";

  const nombre = document.createElement("span");
  nombre.className = "persona__nombre";
  nombre.textContent = persona.nombre;
  nombre.title = persona.nombre; // al pasar el mouse se ve completo

  const detalle = document.createElement("span");
  detalle.className = "persona__detalle";
  detalle.textContent = textoDetalle;

  texto.append(nombre, detalle);
  contenedor.replaceChildren(crearAvatar(persona), texto);
}

/** La primera celda de cada fila: avatar con iniciales, nombre y qué hace hoy */
function crearCeldaPersona(persona) {
  const th = document.createElement("th");
  th.scope = "row";

  const contenedor = document.createElement("div");
  contenedor.className = "persona";

  // Las visitas dicen de qué equipo vienen; el apoyo, que es de una empresa tercera; el personal, qué hace hoy
  if (esApoyo(persona)) {
    th.className = "fila-apoyo";
    // Un cupo quitado solo aparece en semanas viejas, por los turnos que tuvo
    pintarPersona(contenedor, persona, persona.activo === false ? "Cupo quitado" : "Empresa tercera");
    if (persona.activo !== false) {
      const quitar = document.createElement("button");
      quitar.type = "button";
      quitar.className = "fila-apoyo__quitar";
      quitar.dataset.quitarApoyo = persona.id;
      quitar.textContent = "×";
      quitar.title = `Quitar ${persona.nombre}`;
      quitar.setAttribute("aria-label", `Quitar la fila ${persona.nombre}`);
      contenedor.append(quitar);
    }
  } else if (esVisitante(persona)) {
    th.className = "fila-visitante";
    pintarPersona(contenedor, persona, motivoVisita(persona));
  } else {
    const { fechaISO, esHoy } = diaDeReferencia();
    pintarPersona(contenedor, persona, `${esHoy ? "Hoy" : "Lunes"}: ${describirDia(asignacionDe(persona.id, fechaISO))}`);
  }

  th.append(contenedor);
  return th;
}

/** Dibuja una fila por persona (según el filtro), con 7 celdas. Las visitas de otros equipos van al final */
function renderizarCuerpo() {
  const personal =
    estado.filtro === "TODOS"
      ? filasDelEquipo()
      : filasDelEquipo().filter((persona) => trabajaEnJornada(persona.id, estado.filtro));

  if (personal.length === 0) {
    const fila = document.createElement("tr");
    const celda = document.createElement("td");
    celda.colSpan = 8;
    celda.className = "tabla-turnos__vacio";
    celda.textContent =
      estado.filtro === "TODOS"
        ? "Este equipo todavía no tiene personal. El administrador lo puede trasladar desde Administración."
        : `Nadie tiene turnos de jornada ${JORNADAS[estado.filtro]} esta semana.`;
    fila.append(celda);
    elementos.cuerpo.replaceChildren(fila);
    return;
  }

  const filas = document.createDocumentFragment();
  let filaAgregarPuesta = false;

  for (const persona of personal) {
    // Después de los cupos de apoyo (antes de las visitas): el botón para agregar otro
    if (esVisitante(persona) && !filaAgregarPuesta) {
      filas.append(crearFilaAgregarApoyo());
      filaAgregarPuesta = true;
    }

    const fila = document.createElement("tr");
    fila.append(crearCeldaPersona(persona));

    for (const fecha of estado.dias) {
      fila.append(crearCelda(persona, fecha));
    }

    filas.append(fila);
  }
  if (!filaAgregarPuesta) filas.append(crearFilaAgregarApoyo());

  elementos.cuerpo.replaceChildren(filas);
}

/** Fila con el botón "+ Agregar apoyo" (por si un día llegan más personas de la empresa tercera) */
function crearFilaAgregarApoyo() {
  const fila = document.createElement("tr");
  fila.className = "fila-agregar-apoyo";
  const celda = document.createElement("td");
  celda.colSpan = 8;
  const boton = document.createElement("button");
  boton.type = "button";
  boton.className = "boton boton--secundario boton--chico";
  boton.dataset.accion = "agregar-apoyo";
  boton.textContent = "+ Agregar fila de apoyo";
  const ayuda = document.createElement("span");
  ayuda.className = "fila-agregar-apoyo__ayuda";
  ayuda.textContent = "Si un día llegan más personas de la empresa tercera";
  celda.append(boton, ayuda);
  fila.append(celda);
  return fila;
}

/** Vuelve a pedir los cupos de apoyo del equipo y redibuja el calendario */
async function recargarApoyos() {
  estado.apoyos = await api.listarApoyos(estado.equipo.id);
  await renderizarCalendario();
}

/** Botón "+ Agregar fila de apoyo" */
async function agregarFilaApoyo() {
  try {
    await api.agregarApoyo(estado.equipo.id);
  } catch (error) {
    await avisar({ titulo: "No se pudo agregar", mensaje: error.message, tipo: "error" });
    return;
  }
  await recargarApoyos();
}

/** Botón "×" de una fila de apoyo */
async function quitarFilaApoyo(apoyoId) {
  const apoyo = estado.apoyos.find((a) => a.id === apoyoId);
  const confirmado = await confirmar({
    titulo: `¿Quitar ${apoyo.nombre}?`,
    mensaje: "La fila desaparece del calendario. Si tuvo turnos en semanas pasadas, esos se conservan.",
    aceptar: "Quitar",
    peligro: true,
  });
  if (!confirmado) return;

  try {
    await api.quitarApoyo(apoyoId);
  } catch (error) {
    await avisar({ titulo: "No se pudo quitar", mensaje: error.message, tipo: "error" });
    return;
  }
  await recargarApoyos();
}

/** Los tres números de arriba de la tabla */
function renderizarContadores() {
  const turnos = turnosSemana();
  const puestosCubiertos = new Set(turnos.map((turno) => turno.puestoId)).size;
  const horasTotales = turnos.reduce((total, turno) => total + horasDe(turno), 0);

  const datos = [
    [turnos.length, turnos.length === 1 ? "turno programado" : "turnos programados"],
    [`${puestosCubiertos} de ${estado.puestos.length}`, "puestos con turno"],
    [horasTotales, "horas totales"],
  ];

  elementos.contadores.replaceChildren(
    ...datos.map(([numero, texto]) => {
      const item = document.createElement("li");
      item.className = "contadores__item";
      const fuerte = document.createElement("strong");
      fuerte.textContent = numero;
      item.append(fuerte, ` ${texto}`);
      return item;
    })
  );
}

/** Llena un cuadro del resumen: título, número grande y detalle */
function pintarIndicador(contenedor, { titulo, numero, detalle, variante }) {
  contenedor.className = variante ? `indicador indicador--${variante}` : "indicador";
  contenedor.innerHTML = "";
  for (const [clase, texto] of [["titulo", titulo], ["numero", numero], ["detalle", detalle]]) {
    const span = document.createElement("span");
    span.className = `indicador__${clase}`;
    span.textContent = texto;
    contenedor.append(span);
  }
}

/** El panel de la derecha: sin cubrir, disponibles y horas por persona */
function renderizarResumen() {
  // Puestos sin cubrir sumando los 7 días
  const sinCubrir = estado.dias.reduce((total, fecha) => total + puestosSinCubrir(aFechaISO(fecha)), 0);
  pintarIndicador(elementos.resumenSinCubrir, {
    titulo: "Turnos sin cubrir",
    numero: sinCubrir,
    detalle: sinCubrir > 0 ? "Requieren atención" : "Todo cubierto",
    variante: sinCubrir > 0 ? "alerta" : "ok",
  });

  // Disponibles: quien no tiene descanso ni ausencia ese día
  const { fechaISO, esHoy } = diaDeReferencia();
  // (si está prestada a otro equipo ese día, no está disponible aquí)
  const disponibles = estado.personal.filter((persona) => {
    const asignacion = asignacionDe(persona.id, fechaISO);
    return !asignacion || (asignacion.tipo === TIPOS_DIA.TURNO && !esDeOtroEquipo(asignacion));
  }).length;
  pintarIndicador(elementos.resumenDisponibles, {
    titulo: esHoy ? "Disponibles hoy" : "Disponibles el lunes",
    numero: disponibles,
    detalle: `De ${estado.personal.length} personas en total`,
  });

  // Horas por persona con una barra hasta la meta semanal
  const meta = CONFIG.META_HORAS_SEMANA;
  elementos.resumenMeta.textContent = `Meta ${meta} h`;

  elementos.resumenHoras.replaceChildren(
    ...estado.personal.map((persona) => {
      const horas = horasSemana(persona.id);
      const fila = document.createElement("li");
      fila.className = horas > meta ? "horas-equipo__fila horas-equipo__fila--exceso" : "horas-equipo__fila";

      const nombre = document.createElement("span");
      nombre.className = "horas-equipo__nombre";
      nombre.textContent = persona.nombre;
      nombre.title = persona.nombre;

      const valor = document.createElement("span");
      valor.className = "horas-equipo__valor";
      valor.textContent = `${horas} h`;

      const barra = document.createElement("meter");
      barra.className = "horas-equipo__barra";
      barra.min = 0;
      barra.max = meta;
      barra.value = Math.min(horas, meta);
      barra.setAttribute("aria-label", `${persona.nombre}: ${horas} de ${meta} horas`);

      fila.append(nombre, valor, barra);
      return fila;
    })
  );
}

/** Nombre de cada grupo de reglas, en el orden en que se muestran */
const GRUPOS_REGLAS = [
  ["restricciones", "Restricciones"],
  ["horas", `Máximo ${CONFIG.META_HORAS_SEMANA} h`],
  ["jornadas", `${CONFIG.DIAS_LARGOS_SEMANA} días de ${CONFIG.HORAS_DIA_LARGO} h`],
  ["descansos", `${CONFIG.DIAS_DESCANSO_SEMANA} descansos`],
  ["cobertura", "Puestos cubiertos"],
];

/** Revisa las reglas de la semana visible y muestra un acordeón por regla */
function renderizarReglas() {
  // Se recuerda qué grupos estaban abiertos, para no cerrarlos al redibujar
  const abiertos = new Set(
    [...elementos.resumenReglas.querySelectorAll("details[open]")].map((detalle) => detalle.dataset.regla)
  );

  const avisos = validarSemana({
    asignaciones: [...estado.asignaciones.values()],
    dias: estado.dias,
    personal: estado.personal,
    puestos: estado.puestos,
  });

  elementos.resumenReglas.replaceChildren(
    ...GRUPOS_REGLAS.map(([regla, titulo]) => {
      const delGrupo = avisos.filter((aviso) => aviso.regla === regla);

      const detalle = document.createElement("details");
      detalle.dataset.regla = regla;
      detalle.className = delGrupo.length === 0 ? "regla regla--ok" : "regla";
      detalle.open = abiertos.has(regla) && delGrupo.length > 0;

      const resumen = document.createElement("summary");
      const cantidad = document.createElement("span");
      cantidad.className = "regla__cantidad";
      cantidad.textContent = delGrupo.length === 0 ? "✓" : delGrupo.length;
      cantidad.setAttribute("aria-label", delGrupo.length === 0 ? "se cumple" : `${delGrupo.length} avisos`);
      resumen.append(titulo, cantidad);
      detalle.append(resumen);

      if (delGrupo.length > 0) {
        const lista = document.createElement("ul");
        lista.className = "regla__lista";
        for (const aviso of delGrupo) {
          const item = document.createElement("li");
          item.textContent = aviso.texto;
          lista.append(item);
        }
        detalle.append(lista);
      } else {
        // Si se cumple, no hay nada que abrir
        resumen.addEventListener("click", (evento) => evento.preventDefault());
      }

      return detalle;
    })
  );
}

/** Dibuja todo con lo que ya está en "estado" (sin pedir datos otra vez) */
function renderizarVista() {
  renderizarEncabezado();
  renderizarCuerpo();
  renderizarContadores();
  renderizarResumen();
  renderizarReglas();
  renderizarPublicacion(); // "Publicada", "Sin publicar" o "N cambios sin publicar"
  renderizarTablero(); // el tablero usa los mismos datos: siempre queda al día
}

/**
 * Pide las asignaciones de la semana actual y dibuja todo el calendario.
 * Es "async" porque pedir datos toma tiempo (sobre todo cuando haya backend).
 */
async function renderizarCalendario() {
  if (!estado.equipo) return; // sin sesión no hay calendario
  const lunesPedido = estado.lunes;
  const equipoPedido = estado.equipo;
  const dias = obtenerDiasSemana(lunesPedido);
  elementos.rango.textContent = formatearRango(dias[0], dias[6]);

  // Las asignaciones de la semana y su última versión publicada, al mismo tiempo
  const [lista, publicacion] = await Promise.all([
    api.listarAsignaciones(equipoPedido.id, aFechaISO(dias[0]), aFechaISO(dias[6])),
    api.obtenerPublicacion(equipoPedido.id, aFechaISO(dias[0])),
  ]);

  // Visitas: personas de otros equipos con asignaciones de este equipo en la semana
  // (prestadas, o trasladadas a otro equipo después de trabajar aquí)
  const propios = new Set([...estado.personal, ...estado.apoyos].map((persona) => persona.id));
  const idsVisitantes = [...new Set(lista.map((a) => a.personaId).filter((id) => !propios.has(id)))];
  const visitantes = idsVisitantes.length > 0 ? await api.obtenerColaboradores(idsVisitantes) : [];

  // Si mientras esperábamos el usuario cambió de semana o de equipo, esta respuesta ya no sirve
  if (lunesPedido !== estado.lunes || equipoPedido !== estado.equipo) return;

  estado.dias = dias;
  estado.visitantes = visitantes;
  estado.publicacion = publicacion;
  estado.asignaciones = new Map(
    lista.map((asignacion) => [claveAsignacion(asignacion.personaId, asignacion.fecha), asignacion])
  );
  renderizarVista();
}

/** Cambia el filtro de jornada y vuelve a dibujar (no hace falta pedir datos) */
function cambiarFiltro(jornada) {
  estado.filtro = jornada;
  for (const boton of elementos.filtros.querySelectorAll("[data-jornada]")) {
    boton.setAttribute("aria-pressed", String(boton.dataset.jornada === jornada));
  }
  renderizarVista();
}


/** Avanza (+1) o retrocede (-1) semanas y vuelve a dibujar */
function cambiarSemana(cantidadSemanas) {
  estado.lunes = sumarDias(estado.lunes, cantidadSemanas * 7);
  renderizarCalendario();
}
