/**
 * Portal del colaborador (mi-horario.html). Pensado sobre todo para el celular.
 * Dos pestañas, siempre con lo que el líder ya publicó:
 *  - "Mi horario": su día de hoy y su semana.
 *  - "Mi equipo": todos los puestos y quién los ocupa, día por día. Solo para ver.
 */

const portal = {
  contenido: document.querySelector("#portal"),
  sesion: document.querySelector("#portal-sesion"),
  avatar: document.querySelector("#portal-avatar"),
  nombre: document.querySelector("#portal-nombre"),
  botonSalir: document.querySelector("#btn-portal-salir"),
  equipo: document.querySelector("#portal-equipo"),
  saludo: document.querySelector("#portal-saludo"),
  hoy: document.querySelector("#portal-hoy"),
  rango: document.querySelector("#portal-rango"),
  botonAnterior: document.querySelector("#btn-portal-anterior"),
  botonSiguiente: document.querySelector("#btn-portal-siguiente"),
  estado: document.querySelector("#portal-estado"),
  resumen: document.querySelector("#portal-resumen"),
  dias: document.querySelector("#portal-dias"),

  tabMio: document.querySelector("#tab-mio"),
  tabEquipo: document.querySelector("#tab-equipo"),
  panelMio: document.querySelector("#panel-mio"),
  panelEquipo: document.querySelector("#panel-equipo"),
  equipoEstado: document.querySelector("#equipo-estado"),
  equipoDias: document.querySelector("#equipo-dias"),
  equipoPuestos: document.querySelector("#equipo-puestos"),
  equipoNoTrabajan: document.querySelector("#equipo-no-trabajan"),
  tePiden: document.querySelector("#portal-te-piden"),
  solicitudes: document.querySelector("#portal-solicitudes"),
};

/** La ventana "Pedir un cambio" */
const solicitudUI = {
  dialogo: document.querySelector("#dialogo-solicitud"),
  formulario: document.querySelector("#form-solicitud"),
  subtitulo: document.querySelector("#solicitud-subtitulo"),
  camposHorario: document.querySelector("#solicitud-horario"),
  inicio: document.querySelector("#solicitud-inicio"),
  fin: document.querySelector("#solicitud-fin"),
  rapidos: document.querySelector("#solicitud-rapidos"),
  resumenHorario: document.querySelector("#solicitud-resumen"),
  camposIntercambio: document.querySelector("#solicitud-intercambio"),
  companero: document.querySelector("#solicitud-companero"),
  fechaCompanero: document.querySelector("#solicitud-fecha-companero"),
  camposAusencia: document.querySelector("#solicitud-ausencia"),
  tipoAusencia: document.querySelector("#solicitud-tipo-ausencia"),
  comentario: document.querySelector("#solicitud-comentario"),
  error: document.querySelector("#solicitud-error"),
  botonCancelar: document.querySelector("#btn-solicitud-cancelar"),
};

/** Lo que cambia en esta página */
const estadoPortal = {
  usuario: null, // el colaborador que entró
  lunes: obtenerLunes(new Date()), // la semana que se está viendo
  pestana: "mio", // "mio" o "equipo"
  diaEquipo: (new Date().getDay() + 6) % 7, // día elegido en "Mi equipo" (0 = lunes); empieza en hoy
  horarioEquipo: null, // lo último que llegó de api.horarioDeMiEquipo
  miSemana: null, // lo último que llegó de api.miHorario (para la ventana "Pedir un cambio")
  solicitudFecha: null, // el día para el que se está pidiendo un cambio
};

/* ============================================================
   AYUDANTES
   ============================================================ */

/* (obtenerIniciales y nombreTipoAusencia están en textos.js; formatearMomento en fechas.js) */

/** "miércoles, 11 de noviembre" con la primera letra en mayúscula */
function fechaBonita(fechaISO) {
  const texto = formatearFechaLarga(new Date(`${fechaISO}T00:00`));
  return texto[0].toUpperCase() + texto.slice(1);
}

/** Título y detalle de un día, en palabras: lo usan la tarjeta de hoy y la lista de la semana */
function describirDiaPortal(asignacion) {
  if (!asignacion) return { titulo: "Sin turno publicado", detalle: "", variante: "vacio" };
  if (asignacion.tipo === TIPOS_DIA.DESCANSO) return { titulo: "Descanso", detalle: "", variante: "descanso" };
  if (asignacion.tipo === TIPOS_DIA.AUSENCIA) {
    return { titulo: "Ausencia", detalle: nombreTipoAusencia(asignacion.tipoAusencia), variante: "ausencia" };
  }
  const jornada = obtenerJornada(asignacion.horaInicio);
  const horas = calcularHoras(asignacion.horaInicio, asignacion.horaFin);
  return {
    titulo: asignacion.puestoNombre,
    detalle:
      `${formatearHorario(asignacion.horaInicio, asignacion.horaFin)} · ${horas} h · ${JORNADAS[jornada]}` +
      (asignacion.enOtroEquipo ? ` · en ${asignacion.equipoNombre}` : ""),
    variante: jornada.toLowerCase(),
  };
}

/* ============================================================
   DIBUJAR
   ============================================================ */

/** La tarjeta grande de hoy (siempre de la semana actual, aunque se esté viendo otra) */
async function pintarHoy() {
  const hoy = aFechaISO(new Date());
  const horario = await api.miHorario(estadoPortal.usuario.id, aFechaISO(obtenerLunes(new Date())));
  const asignacion = horario.dias.find((dia) => dia.fecha === hoy)?.asignacion ?? null;

  const etiqueta = document.createElement("p");
  etiqueta.className = "portal-hoy__etiqueta";
  etiqueta.textContent = `Hoy · ${fechaBonita(hoy)}`;
  const titulo = document.createElement("p");
  titulo.className = "portal-hoy__titulo";
  const detalle = document.createElement("p");
  detalle.className = "portal-hoy__detalle";
  const partes = [etiqueta, titulo, detalle];

  if (!horario.publicada && !asignacion) {
    portal.hoy.className = "portal-hoy portal-hoy--vacio";
    titulo.textContent = "Tu horario de esta semana aún no está publicado";
    detalle.textContent = "Tu líder lo publicará pronto. Vuelve a revisar más tarde.";
  } else if (!asignacion) {
    portal.hoy.className = "portal-hoy portal-hoy--vacio";
    titulo.textContent = "Hoy no tienes turno programado";
    detalle.textContent = "";
  } else {
    const dia = describirDiaPortal(asignacion);
    portal.hoy.className = `portal-hoy portal-hoy--${dia.variante}`;
    if (asignacion.tipo === TIPOS_DIA.TURNO) {
      titulo.textContent = dia.titulo;
      // "Zona CAT", pero "Zonas verdes" y "Zona 1 y 2" sin repetir la palabra
      const zona = asignacion.zonaNombre && (/^zona/i.test(asignacion.zonaNombre) ? asignacion.zonaNombre : `Zona ${asignacion.zonaNombre}`);
      detalle.textContent = [dia.detalle, zona].filter(Boolean).join(" · ");
      // Qué debe hacer en el puesto
      if (asignacion.actividades.length > 0) {
        const subtitulo = document.createElement("p");
        subtitulo.className = "portal-hoy__subtitulo";
        subtitulo.textContent = "Qué debes hacer";
        const lista = document.createElement("ul");
        lista.className = "portal-hoy__actividades";
        for (const actividad of asignacion.actividades) {
          const item = document.createElement("li");
          item.textContent = actividad;
          lista.append(item);
        }
        partes.push(subtitulo, lista);
      }
    } else if (asignacion.tipo === TIPOS_DIA.DESCANSO) {
      titulo.textContent = "Hoy descansas";
      detalle.textContent = "¡Que lo disfrutes!";
    } else {
      titulo.textContent = "Hoy tienes ausencia";
      detalle.textContent = dia.detalle;
    }
  }
  portal.hoy.replaceChildren(...partes);
}

/** La semana que se está viendo: estado de publicación, totales y un renglón por día */
async function pintarSemana() {
  const lunesPedido = estadoPortal.lunes;
  const dias = obtenerDiasSemana(lunesPedido);
  portal.rango.textContent = formatearRango(dias[0], dias[6]);

  const horario = await api.miHorario(estadoPortal.usuario.id, aFechaISO(lunesPedido));
  if (lunesPedido !== estadoPortal.lunes) return; // cambió de semana mientras esperaba

  // ¿Ya se publicó?
  portal.estado.className = horario.publicada ? "portal__estado portal__estado--ok" : "portal__estado";
  portal.estado.textContent = horario.publicada
    ? `Publicado por tu líder el ${formatearMomento(horario.publicadaEn)}` // sin punto: ya termina en "p. m."
    : "Tu líder todavía no ha publicado esta semana.";

  actualizarBotonesVolver();

  // Si no hay nada que mostrar, un mensaje claro en vez de 7 renglones vacíos
  const sinDias = horario.dias.every((d) => !d.asignacion);
  portal.resumen.hidden = sinDias;
  portal.dias.hidden = sinDias;
  if (sinDias) {
    const rango = formatearRango(dias[0], dias[6]);
    portal.estado.textContent = horario.publicada
      ? `No tienes días programados en la semana de ${rango}.`
      : `Tu líder todavía no ha publicado la semana de ${rango}.`;
    return;
  }

  // Totales de la semana
  const turnos = horario.dias.filter((d) => d.asignacion?.tipo === TIPOS_DIA.TURNO);
  const horas = turnos.reduce((total, d) => total + calcularHoras(d.asignacion.horaInicio, d.asignacion.horaFin), 0);
  const descansos = horario.dias.filter((d) => d.asignacion?.tipo === TIPOS_DIA.DESCANSO).length;
  const datos = [
    [horas, "horas"],
    [turnos.length, turnos.length === 1 ? "turno" : "turnos"],
    [descansos, descansos === 1 ? "descanso" : "descansos"],
  ];
  portal.resumen.replaceChildren(
    ...datos.map(([numero, texto]) => {
      const item = document.createElement("li");
      item.className = "contadores__item";
      const fuerte = document.createElement("strong");
      fuerte.textContent = numero;
      item.append(fuerte, ` ${texto}`);
      return item;
    })
  );

  // Un renglón por día
  const hoy = aFechaISO(new Date());
  portal.dias.replaceChildren(
    ...horario.dias.map(({ fecha, asignacion }, indice) => {
      const dia = describirDiaPortal(asignacion);
      const item = document.createElement("li");
      item.className = `portal-dia portal-dia--${dia.variante}${fecha === hoy ? " portal-dia--hoy" : ""}`;

      const cuando = document.createElement("span");
      cuando.className = "portal-dia__cuando";
      const nombreDia = document.createElement("strong");
      nombreDia.textContent = NOMBRES_DIAS[indice];
      const numero = document.createElement("span");
      numero.textContent = new Date(`${fecha}T00:00`).getDate();
      cuando.append(nombreDia, numero);

      const texto = document.createElement("span");
      texto.className = "portal-dia__texto";
      const titulo = document.createElement("strong");
      titulo.textContent = dia.titulo;
      texto.append(titulo);
      if (dia.detalle) {
        const detalle = document.createElement("span");
        detalle.className = "portal-dia__detalle";
        detalle.textContent = dia.detalle;
        texto.append(detalle);
      }

      item.append(cuando, texto);
      if (fecha === hoy) {
        const marca = document.createElement("span");
        marca.className = "portal-dia__hoy";
        marca.textContent = "Hoy";
        item.append(marca);
      }
      // "Pedir cambio": de hoy en adelante, en días con turno o descanso de su propio equipo
      const sePuedePedir =
        asignacion && asignacion.tipo !== TIPOS_DIA.AUSENCIA && !asignacion.enOtroEquipo && fecha >= hoy;
      if (sePuedePedir) {
        const pedir = document.createElement("button");
        pedir.type = "button";
        pedir.className = "boton boton--secundario boton--chico portal-dia__pedir";
        pedir.dataset.fecha = fecha;
        pedir.textContent = "Pedir cambio";
        pedir.setAttribute("aria-label", `Pedir un cambio para el ${formatearFechaLarga(new Date(`${fecha}T00:00`))}`);
        item.append(pedir);
      }
      return item;
    })
  );
  estadoPortal.miSemana = horario; // para la ventana "Pedir un cambio"
}

/* ============================================================
   SOLICITUDES DEL TRABAJADOR
   ============================================================ */

/** Abre "Pedir un cambio" para un día. Solo se muestran las opciones que tienen sentido ese día */
async function abrirSolicitud(fecha) {
  const asignacion = estadoPortal.miSemana.dias.find((d) => d.fecha === fecha)?.asignacion;
  const tieneTurno = asignacion?.tipo === TIPOS_DIA.TURNO;
  estadoPortal.solicitudFecha = fecha;

  solicitudUI.formulario.reset();
  solicitudUI.error.textContent = "";
  solicitudUI.subtitulo.textContent = `${fechaBonita(fecha)} · Tienes: ${describirDiaPortal(asignacion).titulo}${tieneTurno ? ` (${formatearHorario(asignacion.horaInicio, asignacion.horaFin)})` : ""}`;

  // Con descanso solo tiene sentido cambiar con un compañero
  const disponibles = tieneTurno
    ? Object.values(TIPOS_SOLICITUD)
    : [TIPOS_SOLICITUD.INTERCAMBIO];
  for (const etiqueta of solicitudUI.formulario.querySelectorAll("[data-opcion]")) {
    etiqueta.hidden = !disponibles.includes(etiqueta.dataset.opcion);
  }
  solicitudUI.formulario.elements.tipoSolicitud.value = disponibles[0];
  if (tieneTurno) {
    // Arranca con su horario actual
    solicitudUI.inicio.value = asignacion.horaInicio;
    solicitudUI.fin.value = asignacion.horaFin;
    await llenarHorariosSolicitud(fecha);
  }
  actualizarHorarioSolicitud();

  // Compañeros y días para el intercambio (los días de esa semana, de hoy en adelante)
  const companeros = await api.companerosParaIntercambio(estadoPortal.usuario.id);
  llenarSelector(solicitudUI.companero, companeros.map((c) => [c.id, c.nombre]), "Selecciona a tu compañero…");
  const hoy = aFechaISO(new Date());
  const diasSemana = estadoPortal.miSemana.dias.map((d) => d.fecha).filter((f) => f >= hoy);
  llenarSelector(solicitudUI.fechaCompanero, diasSemana.map((f) => [f, f === fecha ? `${fechaBonita(f)} (el mismo día)` : fechaBonita(f)]));
  solicitudUI.fechaCompanero.value = fecha;

  actualizarCamposSolicitud();
  solicitudUI.dialogo.showModal();
}

/** "Horarios de siempre" para "Cambiar mi horario": los de su equipo (los define su líder) */
async function llenarHorariosSolicitud(fecha) {
  const lunes = aFechaISO(obtenerLunes(new Date(`${fecha}T00:00`)));
  const equipo = await api.horarioDeMiEquipo(estadoPortal.usuario.id, lunes);
  pintarHorariosRapidos(solicitudUI.rapidos, equipo.horarios);
}

/** Muestra las horas y el resumen; marca el horario de siempre que coincida */
function actualizarHorarioSolicitud() {
  const entrada = solicitudUI.inicio.value;
  const salida = solicitudUI.fin.value;
  marcarHorarioRapido(solicitudUI.rapidos, entrada, salida);
  pintarResumenHorario(solicitudUI.resumenHorario, entrada, salida);
}

/** Llena un <select> con pares [valor, texto]; con "vacia", agrega primero una opción vacía */
function llenarSelector(selector, pares, vacia) {
  const opciones = pares.map(([valor, texto]) => {
    const opcion = document.createElement("option");
    opcion.value = valor;
    opcion.textContent = texto;
    return opcion;
  });
  if (vacia) {
    const opcion = document.createElement("option");
    opcion.value = "";
    opcion.textContent = vacia;
    opciones.unshift(opcion);
  }
  selector.replaceChildren(...opciones);
}

/** Muestra solo los campos del tipo elegido */
function actualizarCamposSolicitud() {
  const tipo = solicitudUI.formulario.elements.tipoSolicitud.value;
  solicitudUI.camposHorario.hidden = tipo !== TIPOS_SOLICITUD.CAMBIO_HORARIO;
  solicitudUI.camposIntercambio.hidden = tipo !== TIPOS_SOLICITUD.INTERCAMBIO;
  solicitudUI.camposAusencia.hidden = tipo !== TIPOS_SOLICITUD.AUSENCIA;
  solicitudUI.error.textContent = "";
}

/** "Enviar solicitud" */
async function enviarSolicitud(evento) {
  evento.preventDefault();
  solicitudUI.error.textContent = "";
  const tipo = solicitudUI.formulario.elements.tipoSolicitud.value;
  try {
    await api.crearSolicitud(estadoPortal.usuario.id, {
      tipo,
      fecha: estadoPortal.solicitudFecha,
      horaInicio: solicitudUI.inicio.value,
      horaFin: solicitudUI.fin.value,
      tipoAusencia: solicitudUI.tipoAusencia.value,
      companeroId: Number(solicitudUI.companero.value) || null,
      fechaCompanero: solicitudUI.fechaCompanero.value,
      comentario: solicitudUI.comentario.value,
    });
  } catch (error) {
    solicitudUI.error.textContent = error.message;
    return;
  }
  solicitudUI.dialogo.close();
  await pintarSolicitudes();
  await avisar({
    titulo: "Solicitud enviada",
    mensaje:
      tipo === TIPOS_SOLICITUD.INTERCAMBIO
        ? "Primero tiene que aceptar tu compañero y después tu líder. Puedes seguirla en \"Mis solicitudes\"."
        : "Tu líder la revisará. Puedes seguirla en \"Mis solicitudes\".",
  });
}

/** Una solicitud en la lista: tipo, estado, detalle y (si toca) los botones */
function crearItemSolicitud(solicitud, { botones = [] } = {}) {
  const item = document.createElement("li");
  item.className = `prestamo solicitud solicitud--${solicitud.estado.toLowerCase()}`;

  const encabezado = document.createElement("div");
  encabezado.className = "prestamo__encabezado";
  const titulo = document.createElement("strong");
  titulo.textContent = TEXTO_TIPO_SOLICITUD[solicitud.tipo];
  const estado = document.createElement("span");
  estado.className = `prestamo__estado solicitud__estado--${solicitud.estado.toLowerCase()}`;
  estado.textContent = TEXTO_ESTADO_SOLICITUD[solicitud.estado];
  encabezado.append(titulo, estado);
  item.append(encabezado);

  const soyQuienPide = solicitud.solicitanteId === estadoPortal.usuario.id;
  const nombres = soyQuienPide ? { solicitante: "tú" } : { companero: "tú" };
  for (const linea of lineasSolicitud(solicitud, nombres)) {
    const parrafo = document.createElement("p");
    parrafo.className = "prestamo__detalle";
    parrafo.textContent = linea;
    item.append(parrafo);
  }

  if (botones.length > 0) {
    const fila = document.createElement("div");
    fila.className = "prestamo__botones";
    for (const [accion, texto, clase] of botones) {
      const boton = document.createElement("button");
      boton.type = "button";
      boton.className = `boton ${clase} boton--chico`;
      boton.dataset.solicitudId = solicitud.id;
      boton.dataset.accion = accion;
      boton.textContent = texto;
      fila.append(boton);
    }
    item.append(fila);
  }
  return item;
}

/** "Mis solicitudes": arriba los intercambios que me proponen; abajo lo que pedí */
async function pintarSolicitudes() {
  const { mias, paraMi } = await api.misSolicitudes(estadoPortal.usuario.id);

  portal.tePiden.replaceChildren();
  if (paraMi.length > 0) {
    const titulo = document.createElement("h4");
    titulo.className = "no-trabajan__titulo";
    titulo.textContent = `Te proponen un intercambio (${paraMi.length})`;
    const lista = document.createElement("ul");
    lista.className = "prestamos__lista";
    for (const solicitud of paraMi) {
      const item = crearItemSolicitud(solicitud, {
        botones: [
          ["rechazar-intercambio", "No acepto", "boton--secundario"],
          ["aceptar-intercambio", "Acepto", "boton--primario"],
        ],
      });
      // Quién lo propone
      const quien = document.createElement("p");
      quien.className = "prestamo__detalle";
      quien.textContent = `Te lo propone ${solicitud.solicitanteNombre}.`;
      item.querySelector(".prestamo__encabezado").after(quien);
      lista.append(item);
    }
    portal.tePiden.append(titulo, lista);
  }

  if (mias.length === 0) {
    const vacio = document.createElement("li");
    vacio.className = "prestamos__vacio";
    vacio.textContent = "No has pedido ningún cambio.";
    portal.solicitudes.replaceChildren(vacio);
    return;
  }
  portal.solicitudes.replaceChildren(
    ...mias.map((solicitud) => {
      const abierta = [ESTADOS_SOLICITUD.ESPERA_COMPANERO, ESTADOS_SOLICITUD.PENDIENTE].includes(solicitud.estado);
      return crearItemSolicitud(solicitud, { botones: abierta ? [["cancelar", "Cancelar solicitud", "boton--secundario"]] : [] });
    })
  );
}

/** Aceptar o rechazar un intercambio que me proponen, o cancelar una solicitud mía */
async function responderEnPortal(solicitudId, accion) {
  const textos = {
    "aceptar-intercambio": ["¿Aceptar el intercambio?", "Después tu líder decide si lo aprueba.", "Acepto", false],
    "rechazar-intercambio": ["¿No aceptar el intercambio?", "La solicitud se cierra y no cambia nada.", "No acepto", true],
    cancelar: ["¿Cancelar tu solicitud?", "Tu líder ya no la verá como pendiente.", "Cancelar solicitud", true],
  };
  const [titulo, mensaje, aceptar, peligro] = textos[accion];
  if (!(await confirmar({ titulo, mensaje, aceptar, cancelar: "Volver", peligro }))) return;

  try {
    if (accion === "cancelar") await api.cancelarSolicitud(solicitudId, estadoPortal.usuario.id);
    else await api.responderIntercambio(solicitudId, estadoPortal.usuario.id, accion === "aceptar-intercambio");
  } catch (error) {
    await avisar({ titulo: "No se pudo", mensaje: error.message, tipo: "error" });
  }
  await pintarSolicitudes();
}

/* ============================================================
   PESTAÑA "MI EQUIPO" (solo para ver)
   ============================================================ */

/** "6:00 a.m.–2:30 p.m." más corto para que quepa al lado del nombre: "6:00a–2:30p" */
function horarioCorto(horaInicio, horaFin) {
  const corta = (hora) => formatearHora(hora).replace(/ ?([ap])\.m\./, "$1");
  return `${corta(horaInicio)}–${corta(horaFin)}`;
}

/** Pide el calendario publicado del equipo para la semana que se está viendo */
async function pintarEquipo() {
  const lunesPedido = estadoPortal.lunes;
  const horario = await api.horarioDeMiEquipo(estadoPortal.usuario.id, aFechaISO(lunesPedido));
  if (lunesPedido !== estadoPortal.lunes) return; // cambió de semana mientras esperaba
  estadoPortal.horarioEquipo = horario;

  portal.equipoEstado.className = horario.publicada ? "portal__estado portal__estado--ok" : "portal__estado";
  const dias = obtenerDiasSemana(lunesPedido);
  portal.equipoEstado.textContent = horario.publicada
    ? `Publicado el ${formatearMomento(horario.publicadaEn)}`
    : `Tu líder todavía no ha publicado la semana de ${formatearRango(dias[0], dias[6])}.`;
  actualizarBotonesVolver();

  // Sin publicar no hay nada que elegir: se esconden los días
  portal.equipoDias.hidden = !horario.publicada;
  pintarDiasEquipo();
  pintarDiaEquipo();
}

/** "Volver a esta semana": solo aparece cuando se está viendo otra semana */
function actualizarBotonesVolver() {
  const otraSemana = aFechaISO(estadoPortal.lunes) !== aFechaISO(obtenerLunes(new Date()));
  for (const boton of document.querySelectorAll("[data-volver]")) boton.hidden = !otraSemana;
}

/** Vuelve a la semana actual (y en "Mi equipo", al día de hoy) */
function irASemanaActual() {
  estadoPortal.lunes = obtenerLunes(new Date());
  estadoPortal.diaEquipo = (new Date().getDay() + 6) % 7;
  pintarSemana();
  if (estadoPortal.pestana === "equipo") pintarEquipo();
}

/** Los 7 botones de día (Lun 9, Mar 10...); el elegido queda marcado */
function pintarDiasEquipo() {
  const hoy = aFechaISO(new Date());
  portal.equipoDias.replaceChildren(
    ...obtenerDiasSemana(estadoPortal.lunes).map((fecha, indice) => {
      const boton = document.createElement("button");
      boton.type = "button";
      boton.className = aFechaISO(fecha) === hoy ? "dias-chips__boton dias-chips__boton--hoy" : "dias-chips__boton";
      boton.dataset.indice = indice;
      boton.setAttribute("aria-pressed", String(indice === estadoPortal.diaEquipo));
      const nombre = document.createElement("span");
      nombre.textContent = NOMBRES_DIAS[indice];
      const numero = document.createElement("strong");
      numero.textContent = fecha.getDate();
      boton.append(nombre, numero);
      boton.setAttribute("aria-label", formatearFechaLarga(fecha));
      return boton;
    })
  );
}

/** El día elegido: cada zona con sus puestos y quién los ocupa; abajo, quién no trabaja */
function pintarDiaEquipo() {
  const horario = estadoPortal.horarioEquipo;
  if (!horario.publicada) {
    portal.equipoPuestos.replaceChildren();
    portal.equipoNoTrabajan.replaceChildren();
    return;
  }
  const dia = horario.dias[estadoPortal.diaEquipo];

  portal.equipoPuestos.replaceChildren(
    ...horario.zonas
      .filter((zona) => horario.puestos.some((p) => p.zonaId === zona.id))
      .map((zona) => {
        const bloque = document.createElement("section");
        bloque.className = "equipo-zona";
        const titulo = document.createElement("h4");
        titulo.className = "equipo-zona__titulo";
        titulo.textContent = zona.nombre;
        const lista = document.createElement("ul");
        lista.className = "equipo-zona__puestos";

        for (const puesto of horario.puestos.filter((p) => p.zonaId === zona.id)) {
          const ocupantes = dia.turnos.filter((t) => t.puestoId === puesto.id);
          // Un puesto fijo sin nadie (su persona descansa) no es un problema: no se muestra vacío
          if (puesto.fijo && ocupantes.length === 0) continue;

          const item = document.createElement("li");
          item.className = ocupantes.some((o) => o.esTuyo) ? "equipo-puesto equipo-puesto--tuyo" : "equipo-puesto";
          const nombrePuesto = document.createElement("span");
          nombrePuesto.className = "equipo-puesto__nombre";
          nombrePuesto.textContent = puesto.nombre;
          const quienes = document.createElement("span");
          quienes.className = "equipo-puesto__quienes";

          if (ocupantes.length === 0) {
            const libre = document.createElement("span");
            libre.className = "equipo-puesto__libre";
            libre.textContent = "Sin asignar";
            quienes.append(libre);
          }
          for (const ocupante of ocupantes) {
            const persona = document.createElement("span");
            persona.className = `ocupante ocupante--${obtenerJornada(ocupante.horaInicio).toLowerCase()}`;
            const nombre = document.createElement("strong");
            nombre.textContent = ocupante.esTuyo ? "Tú" : ocupante.nombre;
            const hora = document.createElement("span");
            hora.textContent = horarioCorto(ocupante.horaInicio, ocupante.horaFin);
            persona.append(nombre, hora);
            persona.title = `${ocupante.nombre} · ${formatearHorario(ocupante.horaInicio, ocupante.horaFin)}`;
            quienes.append(persona);
          }

          item.append(nombrePuesto, quienes);
          lista.append(item);
        }

        bloque.append(titulo, lista);
        return bloque;
      })
  );

  // Quién no trabaja ese día. De los ausentes NO se dice el motivo (es un dato sensible)
  const grupos = [
    ["Descansan", dia.descansos],
    ["Ausentes", dia.ausentes],
  ].filter(([, lista]) => lista.length > 0);
  portal.equipoNoTrabajan.replaceChildren(
    ...grupos.map(([titulo, lista]) => {
      const bloque = document.createElement("div");
      const subtitulo = document.createElement("h4");
      subtitulo.className = "no-trabajan__titulo";
      subtitulo.textContent = `${titulo} (${lista.length})`;
      const nombres = document.createElement("p");
      nombres.className = "equipo-no-trabajan__nombres";
      nombres.textContent = lista.map((p) => (p.esTuyo ? "Tú" : p.nombre)).join(" · ");
      bloque.append(subtitulo, nombres);
      return bloque;
    })
  );
}

/** Cambia de pestaña: "mio" o "equipo" */
function cambiarPestana(pestana) {
  estadoPortal.pestana = pestana;
  const esEquipo = pestana === "equipo";
  portal.panelMio.hidden = esEquipo;
  portal.panelEquipo.hidden = !esEquipo;
  portal.tabMio.setAttribute("aria-selected", String(!esEquipo));
  portal.tabEquipo.setAttribute("aria-selected", String(esEquipo));
  portal.tabMio.tabIndex = esEquipo ? -1 : 0;
  portal.tabEquipo.tabIndex = esEquipo ? 0 : -1;
  if (esEquipo) pintarEquipo();
}

/** Avanza (+1) o retrocede (-1) semanas: se actualizan las dos pestañas */
function cambiarSemanaPortal(cantidad) {
  estadoPortal.lunes = sumarDias(estadoPortal.lunes, cantidad * 7);
  pintarSemana();
  if (estadoPortal.pestana === "equipo") pintarEquipo();
}

/* ============================================================
   ARRANQUE
   ============================================================ */

portal.botonAnterior.addEventListener("click", () => cambiarSemanaPortal(-1));
portal.botonSiguiente.addEventListener("click", () => cambiarSemanaPortal(1));
for (const boton of document.querySelectorAll("[data-volver]")) boton.addEventListener("click", irASemanaActual);

// Solicitudes
portal.dias.addEventListener("click", (evento) => {
  const boton = evento.target.closest(".portal-dia__pedir");
  if (boton) abrirSolicitud(boton.dataset.fecha);
});
solicitudUI.formulario.addEventListener("change", (evento) => {
  if (evento.target.name === "tipoSolicitud") actualizarCamposSolicitud();
});
solicitudUI.inicio.addEventListener("input", actualizarHorarioSolicitud);
solicitudUI.fin.addEventListener("input", actualizarHorarioSolicitud);
// Toque en un horario de siempre: llena la entrada y la salida
solicitudUI.rapidos.addEventListener("click", (evento) => {
  const boton = evento.target.closest(".horario-rapido");
  if (!boton) return;
  solicitudUI.inicio.value = boton.dataset.inicio;
  solicitudUI.fin.value = boton.dataset.fin;
  actualizarHorarioSolicitud();
});
solicitudUI.formulario.addEventListener("submit", enviarSolicitud);
solicitudUI.botonCancelar.addEventListener("click", () => solicitudUI.dialogo.close());
// Un solo escuchador para los botones de las dos listas (aceptar, no aceptar, cancelar)
for (const lista of [portal.tePiden, portal.solicitudes]) {
  lista.addEventListener("click", (evento) => {
    const boton = evento.target.closest("[data-solicitud-id]");
    if (boton) responderEnPortal(Number(boton.dataset.solicitudId), boton.dataset.accion);
  });
}
for (const tipo of TIPOS_AUSENCIA) {
  const opcion = document.createElement("option");
  opcion.value = tipo.id;
  opcion.textContent = tipo.nombre;
  solicitudUI.tipoAusencia.append(opcion);
}
portal.tabMio.addEventListener("click", () => cambiarPestana("mio"));
portal.tabEquipo.addEventListener("click", () => cambiarPestana("equipo"));
// Con el teclado, las flechas izquierda/derecha cambian de pestaña (como piden las pautas de accesibilidad)
for (const pestana of [portal.tabMio, portal.tabEquipo]) {
  pestana.addEventListener("keydown", (evento) => {
    if (evento.key !== "ArrowLeft" && evento.key !== "ArrowRight") return;
    const otra = pestana === portal.tabMio ? portal.tabEquipo : portal.tabMio;
    otra.focus();
    otra.click();
  });
}
// Un solo escuchador para los 7 botones de día
portal.equipoDias.addEventListener("click", (evento) => {
  const boton = evento.target.closest("[data-indice]");
  if (!boton || !estadoPortal.horarioEquipo) return;
  estadoPortal.diaEquipo = Number(boton.dataset.indice);
  pintarDiasEquipo();
  pintarDiaEquipo();
});
portal.botonSalir.addEventListener("click", async () => {
  await api.cerrarSesion();
  location.replace("ingreso.html");
});

(async () => {
  const usuario = await api.usuarioActual();
  // Sin sesión: a ingresar. Líder o admin: a su app. Esta página es solo para colaboradores
  if (!usuario) return location.replace("ingreso.html");
  if (usuario.rol !== ROLES.COLABORADOR) return location.replace("index.html");
  estadoPortal.usuario = usuario;

  const equipos = await api.listarEquipos();
  portal.avatar.textContent = obtenerIniciales(usuario.nombre);
  portal.nombre.textContent = usuario.nombre;
  portal.equipo.textContent = `Equipo ${equipos.find((e) => e.id === usuario.equipoId)?.nombre ?? ""}`;
  portal.saludo.textContent = `Hola, ${usuario.nombre.split(" ")[0]}`;

  portal.sesion.hidden = false;
  portal.contenido.hidden = false;
  await Promise.all([pintarHoy(), pintarSemana(), pintarSolicitudes()]);
})();
