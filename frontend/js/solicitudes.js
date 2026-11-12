/**
 * Solicitudes de los trabajadores, vistas por el líder (o el admin, en el equipo que esté viendo).
 * El líder aprueba o rechaza. Al aprobar, el cambio queda en el calendario SIN publicar:
 * el líder lo revisa y lo publica cuando quiera (así nada le cambia al equipo sin que él lo vea).
 */

/** Pide las solicitudes del equipo y actualiza el numerito del menú */
async function actualizarSolicitudes() {
  const equipoPedido = estado.equipo;
  const solicitudes = await api.listarSolicitudes(equipoPedido.id);
  if (equipoPedido !== estado.equipo) return; // cambió de equipo mientras esperaba
  estado.solicitudes = solicitudes;

  const pendientes = solicitudes.filter((s) => s.estado === ESTADOS_SOLICITUD.PENDIENTE).length;
  elementos.menuSolicitudesPendientes.hidden = pendientes === 0;
  elementos.menuSolicitudesPendientes.textContent = pendientes;
  elementos.menuSolicitudesPendientes.setAttribute("aria-label", `${pendientes} por responder`);
}

/** La vista: a la izquierda las que esperan al líder; a la derecha el resto */
async function renderizarSolicitudes() {
  await actualizarSolicitudes();
  const pendientes = estado.solicitudes.filter((s) => s.estado === ESTADOS_SOLICITUD.PENDIENTE);
  const otras = estado.solicitudes.filter((s) => s.estado !== ESTADOS_SOLICITUD.PENDIENTE).slice(0, 30);

  elementos.solicitudesPendientesCantidad.textContent = pendientes.length;
  elementos.solicitudesPendientesCantidad.hidden = pendientes.length === 0;

  pintarListaSolicitudes(elementos.solicitudesPendientes, pendientes, "No hay solicitudes por responder.", true);
  pintarListaSolicitudes(elementos.solicitudesOtras, otras, "Todavía no hay otras solicitudes.", false);
}

/** Llena una lista de solicitudes (o deja un mensaje si está vacía) */
function pintarListaSolicitudes(lista, solicitudes, textoVacio, conBotones) {
  if (solicitudes.length === 0) {
    const vacio = document.createElement("li");
    vacio.className = "prestamos__vacio";
    vacio.textContent = textoVacio;
    lista.replaceChildren(vacio);
    return;
  }
  lista.replaceChildren(...solicitudes.map((solicitud) => crearItemSolicitudLider(solicitud, conBotones)));
}

/** Una solicitud: quién, qué pide, el detalle, el comentario y (si está pendiente) los botones */
function crearItemSolicitudLider(solicitud, conBotones) {
  const item = document.createElement("li");
  item.className = `prestamo solicitud solicitud--${solicitud.estado.toLowerCase()}`;

  const encabezado = document.createElement("div");
  encabezado.className = "prestamo__encabezado";
  const quien = document.createElement("strong");
  quien.textContent = solicitud.solicitanteNombre;
  const estadoTexto = document.createElement("span");
  estadoTexto.className = `prestamo__estado solicitud__estado--${solicitud.estado.toLowerCase()}`;
  estadoTexto.textContent = TEXTO_ESTADO_SOLICITUD[solicitud.estado];
  encabezado.append(quien, estadoTexto);

  const tipo = document.createElement("p");
  tipo.className = "solicitud__tipo";
  tipo.textContent =
    TEXTO_TIPO_SOLICITUD[solicitud.tipo] + (solicitud.companeroNombre ? ` con ${solicitud.companeroNombre}` : "");
  item.append(encabezado, tipo);

  for (const linea of lineasSolicitud(solicitud)) {
    const parrafo = document.createElement("p");
    parrafo.className = "prestamo__detalle";
    parrafo.textContent = linea;
    item.append(parrafo);
  }
  if (solicitud.comentario) {
    const comentario = document.createElement("p");
    comentario.className = "solicitud__comentario";
    comentario.textContent = `"${solicitud.comentario}"`;
    item.append(comentario);
  }

  if (conBotones) {
    const botones = document.createElement("div");
    botones.className = "prestamo__botones";
    for (const [accion, texto, clase] of [
      ["rechazar", "Rechazar", "boton boton--secundario"],
      ["aprobar", "Aprobar", "boton boton--primario"],
    ]) {
      const boton = document.createElement("button");
      boton.type = "button";
      boton.className = clase;
      boton.dataset.solicitudId = solicitud.id;
      boton.dataset.accion = accion;
      boton.textContent = texto;
      botones.append(boton);
    }
    item.append(botones);
  }
  return item;
}

/** "Aprobar" o "Rechazar" */
async function responderSolicitudLider(solicitudId, aprobar) {
  const solicitud = estado.solicitudes.find((s) => s.id === solicitudId);
  const confirmado = await confirmar(
    aprobar
      ? {
          titulo: "¿Aprobar la solicitud?",
          mensaje:
            `${TEXTO_TIPO_SOLICITUD[solicitud.tipo]} de ${solicitud.solicitanteNombre}.\n` +
            "El cambio queda en el calendario sin publicar. Revísalo (reglas, puestos sin cubrir) y publícalo.",
          aceptar: "Aprobar",
        }
      : {
          titulo: "¿Rechazar la solicitud?",
          mensaje: `${solicitud.solicitanteNombre} verá que fue rechazada. No cambia nada en el calendario.`,
          aceptar: "Rechazar",
          peligro: true,
        }
  );
  if (!confirmado) return;

  try {
    await api.responderSolicitud(solicitudId, aprobar, estado.usuario.id);
  } catch (error) {
    await avisar({ titulo: "No se pudo responder", mensaje: error.message, tipo: "error" });
    return;
  }
  await renderizarSolicitudes();
}
