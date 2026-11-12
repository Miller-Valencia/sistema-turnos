/**
 * Préstamos entre equipos.
 *  - Desde el panel del turno, un líder pide a alguien de otro equipo (queda PENDIENTE).
 *  - En la vista "Préstamos", el líder dueño de esa persona aprueba o rechaza.
 *    Al aprobar, el turno aparece en el calendario del equipo que lo pidió.
 */

/** Texto y estilo de cada estado */
const TEXTO_ESTADO_PRESTAMO = Object.freeze({
  [ESTADOS_PRESTAMO.PENDIENTE]: "Pendiente",
  [ESTADOS_PRESTAMO.APROBADO]: "Aprobado",
  [ESTADOS_PRESTAMO.RECHAZADO]: "Rechazado",
});

/** Pide los préstamos del equipo y actualiza el numerito del menú */
async function actualizarPrestamos() {
  const equipoPedido = estado.equipo;
  const prestamos = await api.listarPrestamos(equipoPedido.id);
  if (equipoPedido !== estado.equipo) return; // cambió de equipo mientras esperaba
  estado.prestamos = prestamos;

  const pendientes = prestamos.recibidos.filter((p) => p.estado === ESTADOS_PRESTAMO.PENDIENTE).length;
  elementos.menuPrestamosPendientes.hidden = pendientes === 0;
  elementos.menuPrestamosPendientes.textContent = pendientes;
  elementos.menuPrestamosPendientes.setAttribute("aria-label", `${pendientes} por responder`);
}

/** Dibuja la vista "Préstamos": lo que me piden y lo que pedí */
async function renderizarPrestamos() {
  await actualizarPrestamos();
  const { recibidos, enviados } = estado.prestamos;

  const pendientes = recibidos.filter((p) => p.estado === ESTADOS_PRESTAMO.PENDIENTE).length;
  elementos.prestamosRecibidosCantidad.textContent = pendientes;
  elementos.prestamosRecibidosCantidad.hidden = pendientes === 0;

  pintarListaPrestamos(elementos.prestamosRecibidos, recibidos, "recibido", "Nadie ha pedido personal de tu equipo.");
  pintarListaPrestamos(elementos.prestamosEnviados, enviados, "enviado", "No has pedido préstamos. Se piden desde el panel de un turno, después de marcar una ausencia.");
}

/** Llena una lista de préstamos (o deja un mensaje si está vacía) */
function pintarListaPrestamos(lista, prestamos, tipo, textoVacio) {
  if (prestamos.length === 0) {
    const vacio = document.createElement("li");
    vacio.className = "prestamos__vacio";
    vacio.textContent = textoVacio;
    lista.replaceChildren(vacio);
    return;
  }
  lista.replaceChildren(...prestamos.map((prestamo) => crearItemPrestamo(prestamo, tipo)));
}

/** Una solicitud: quién, de qué equipo a cuál, qué día y en qué puesto; y los botones si toca responder */
function crearItemPrestamo(prestamo, tipo) {
  const item = document.createElement("li");
  item.className = `prestamo prestamo--${prestamo.estado.toLowerCase()}`;

  const encabezado = document.createElement("div");
  encabezado.className = "prestamo__encabezado";
  const nombre = document.createElement("strong");
  nombre.textContent = prestamo.colaboradorNombre;
  const etiqueta = document.createElement("span");
  etiqueta.className = `prestamo__estado prestamo__estado--${prestamo.estado.toLowerCase()}`;
  etiqueta.textContent = TEXTO_ESTADO_PRESTAMO[prestamo.estado];
  encabezado.append(nombre, etiqueta);

  const quien = document.createElement("p");
  quien.className = "prestamo__detalle";
  quien.textContent =
    tipo === "recibido"
      ? `Lo pide ${prestamo.equipoDestinoNombre} para ${prestamo.puestoNombre}`
      : `De ${prestamo.equipoOrigenNombre} para ${prestamo.puestoNombre}`;

  const cuando = document.createElement("p");
  cuando.className = "prestamo__detalle";
  const fecha = formatearFechaLarga(new Date(`${prestamo.fecha}T00:00`));
  cuando.textContent = `${fecha} · ${formatearHorario(prestamo.horaInicio, prestamo.horaFin)} · ${calcularHoras(prestamo.horaInicio, prestamo.horaFin)} h`;

  item.append(encabezado, quien, cuando);

  // Solo el líder dueño de la persona responde, y solo mientras esté pendiente
  if (tipo === "recibido" && prestamo.estado === ESTADOS_PRESTAMO.PENDIENTE) {
    const botones = document.createElement("div");
    botones.className = "prestamo__botones";
    for (const [accion, texto, clase] of [
      ["rechazar", "Rechazar", "boton boton--secundario"],
      ["aprobar", "Aprobar", "boton boton--primario"],
    ]) {
      const boton = document.createElement("button");
      boton.type = "button";
      boton.className = clase;
      boton.dataset.prestamoId = prestamo.id;
      boton.dataset.accion = accion;
      boton.textContent = texto;
      botones.append(boton);
    }
    item.append(botones);
  }
  return item;
}

/** "Aprobar" o "Rechazar" una solicitud que me hicieron */
async function responderPrestamo(prestamoId, aprobar) {
  const prestamo = estado.prestamos.recibidos.find((p) => p.id === prestamoId);
  const fecha = formatearFechaLarga(new Date(`${prestamo.fecha}T00:00`));

  const confirmado = await confirmar(
    aprobar
      ? {
          titulo: "¿Aprobar el préstamo?",
          mensaje:
            `${prestamo.colaboradorNombre} trabajará en ${prestamo.equipoDestinoNombre} el ${fecha} ` +
            `(${formatearHorario(prestamo.horaInicio, prestamo.horaFin)}) en ${prestamo.puestoNombre}.\n` +
            "Ese día ya no podrá trabajar en tu equipo.",
          aceptar: "Aprobar",
        }
      : {
          titulo: "¿Rechazar el préstamo?",
          mensaje: `${prestamo.equipoDestinoNombre} no podrá contar con ${prestamo.colaboradorNombre} el ${fecha}.`,
          aceptar: "Rechazar",
          peligro: true,
        }
  );
  if (!confirmado) return;

  try {
    await api.responderPrestamo(prestamoId, aprobar, estado.usuario.id);
  } catch (error) {
    await avisar({ titulo: "No se pudo responder", mensaje: error.message, tipo: "error" });
    return;
  }
  await renderizarPrestamos();
}

/** Desde el panel del turno: pide prestada a una persona de otro equipo para cubrir ese turno */
async function pedirPrestamo(colaboradorId) {
  const { fecha, turno, prestables } = estado.panel;
  const { persona, equipoNombre } = prestables.find((candidato) => candidato.persona.id === colaboradorId);
  const puesto = buscarPuesto(turno.puestoId);

  const confirmado = await confirmar({
    titulo: "¿Pedir préstamo?",
    mensaje:
      `${persona.nombre}, de ${equipoNombre}, cubriría ${puesto.nombre} el ` +
      `${formatearFechaLarga(new Date(`${fecha}T00:00`))} (${formatearHorario(turno.horaInicio, turno.horaFin)}).\n` +
      `El líder de ${equipoNombre} tiene que aprobarlo. Mientras tanto, el puesto sigue sin cubrir.`,
    aceptar: "Enviar solicitud",
  });
  if (!confirmado) return;

  try {
    await api.solicitarPrestamo({
      colaboradorId,
      fecha,
      equipoDestinoId: estado.equipo.id,
      puestoId: turno.puestoId,
      horaInicio: turno.horaInicio,
      horaFin: turno.horaFin,
      solicitadoPor: estado.usuario.id,
    });
  } catch (error) {
    await avisar({ titulo: "No se pudo enviar la solicitud", mensaje: error.message, tipo: "error" });
    return;
  }

  elementos.panel.close();
  await avisar({
    titulo: "Solicitud enviada",
    mensaje: `Cuando el líder de ${equipoNombre} la apruebe, el turno aparecerá en tu calendario. Puedes seguirla en "Préstamos".`,
  });
}
