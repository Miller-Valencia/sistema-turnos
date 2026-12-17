/**
 * Punto de entrada: conecta los botones con sus funciones y arranca la app.
 * Las funciones están en los demás archivos (ver el orden de los <script> en index.html).
 */

/*  EVENTOS */

elementos.botonAnterior.addEventListener("click", () => cambiarSemana(-1));
elementos.botonSiguiente.addEventListener("click", () => cambiarSemana(1));
elementos.botonGenerar.addEventListener("click", prepararSemanaSiguiente);
elementos.botonPublicar.addEventListener("click", publicarSemana);
elementos.botonGenerarGuardar.addEventListener("click", guardarBorrador);
elementos.botonGenerarCancelar.addEventListener("click", () => elementos.dialogoGenerar.close());
// Al cerrar (Cancelar, Guardar o Esc) se descarta el borrador
elementos.dialogoGenerar.addEventListener("close", () => {
  estado.borrador = null;
});

// Delegación de eventos también para los 4 botones de filtro
elementos.filtros.addEventListener("click", (evento) => {
  const boton = evento.target.closest("[data-jornada]");
  if (boton) cambiarFiltro(boton.dataset.jornada);
});

/**
 * Clic en algo con data-persona-id y data-fecha (celda del calendario o tarjeta del tablero).
 * Un turno abre el panel de detalle; vacío, descanso o ausencia abren el formulario.
 */
function abrirDiaDePersona(evento) {
  // Sirve tanto para "Sin asignar" como para una asignación: los dos tienen data-fecha
  const boton = evento.target.closest("button[data-fecha]");
  if (!boton) return;

  const personaId = Number(boton.dataset.personaId);
  const fecha = boton.dataset.fecha;
  const asignacion = asignacionDe(personaId, fecha);

  // Un día que pertenece a otro equipo solo lo cambia el líder de ese equipo
  if (asignacion && esDeOtroEquipo(asignacion)) {
    avisar({
      titulo: `Este día es de ${nombreEquipo(asignacion.equipoId)}`,
      mensaje: `${buscarPersona(personaId).nombre} está programada en ${nombreEquipo(asignacion.equipoId)} ese día. Solo el líder de ese equipo lo puede cambiar.`,
    });
    return;
  }

  // El apoyo no tiene ausencias ni reemplazos: siempre va directo al formulario
  if (asignacion?.tipo === TIPOS_DIA.TURNO && !esApoyo(buscarPersona(personaId))) {
    abrirPanel(personaId, fecha);
  } else {
    abrirFormulario(personaId, fecha);
  }
}

// Un solo "escuchador" para TODAS las celdas (delegación de eventos), y otro para el tablero
elementos.cuerpo.addEventListener("click", abrirDiaDePersona);

// Filas de apoyo: "+ Agregar fila de apoyo" y la "×" de cada fila
elementos.cuerpo.addEventListener("click", (evento) => {
  if (evento.target.closest("[data-accion='agregar-apoyo']")) agregarFilaApoyo();
  const quitar = evento.target.closest("[data-quitar-apoyo]");
  if (quitar) quitarFilaApoyo(Number(quitar.dataset.quitarApoyo));
});
elementos.vistaTablero.addEventListener("click", abrirDiaDePersona);

// Menú: cambiar de vista. El enlace cambia el "#" de la dirección y eso dispara "hashchange"
window.addEventListener("hashchange", mostrarVista);

// Tablero: cambiar de día
elementos.botonDiaAnterior.addEventListener("click", () => cambiarDia(-1));
elementos.botonDiaSiguiente.addEventListener("click", () => cambiarDia(1));
elementos.botonDiaHoy.addEventListener("click", irAHoy);

// Cada minuto se redibuja el tablero de hoy para que "En turno" / "Terminó" estén al día.
// Si estaba mostrando hoy y pasó la medianoche, salta al día nuevo
setInterval(() => {
  if (estado.vista !== "tablero") return;
  if (estado.tableroMostrabaHoy && aFechaISO(estado.diaTablero) !== aFechaISO(new Date())) irAHoy();
  else renderizarTablero();
}, 60 * 1000);

// Panel de detalle
elementos.botonPanelCerrar.addEventListener("click", () => elementos.panel.close());
elementos.botonPanelCambiar.addEventListener("click", cambiarDesdePanel);
elementos.botonPanelReemplazo.addEventListener("click", mostrarReemplazos);
elementos.botonPanelAusencia.addEventListener("click", mostrarFormularioAusencia);
elementos.botonAusenciaCancelar.addEventListener("click", cancelarAusencia);
elementos.botonAusenciaConfirmar.addEventListener("click", marcarAusencia);
elementos.panelTipoAusencia.addEventListener("change", () => {
  elementos.panelAusenciaError.textContent = "";
});
elementos.panelCandidatos.addEventListener("click", (evento) => {
  const boton = evento.target.closest(".candidato");
  if (boton) elegirReemplazo(Number(boton.dataset.personaId));
});
// Personas de otros equipos: pedir préstamo
elementos.panelPrestables.addEventListener("click", (evento) => {
  const boton = evento.target.closest(".candidato");
  if (boton) pedirPrestamo(Number(boton.dataset.personaId));
});
// Clic en el fondo oscuro (fuera del panel) también lo cierra
elementos.panel.addEventListener("click", (evento) => {
  if (evento.target === elementos.panel) elementos.panel.close();
});
elementos.panel.addEventListener("close", () => {
  estado.panel = null;
});

elementos.formulario.addEventListener("change", (evento) => {
  if (evento.target.name === "tipo") actualizarCamposSegunTipo();
});
// "Horarios de siempre": un toque llena la entrada y la salida
elementos.horariosRapidos.addEventListener("click", (evento) => {
  const boton = evento.target.closest(".horario-rapido");
  if (boton) elegirHorarioRapido(boton);
});
// Al elegir un puesto desaparece el aviso "Selecciona un puesto"
elementos.campoPuesto.addEventListener("change", () => limpiarError("puesto"));
// Al elegir el tipo de ausencia desaparece el aviso "Selecciona el tipo de ausencia"
elementos.campoTipoAusencia.addEventListener("change", () => limpiarError("tipoAusencia"));
elementos.campoInicio.addEventListener("input", actualizarHoras);
elementos.campoFin.addEventListener("input", actualizarHoras);
elementos.formulario.addEventListener("submit", manejarEnvio);
elementos.botonCancelar.addEventListener("click", cerrarFormulario);
elementos.botonEliminar.addEventListener("click", manejarEliminar);
// Se dispara siempre que el diálogo se cierra: con Cancelar, con Guardar o con la tecla Esc
elementos.dialogo.addEventListener("close", () => {
  estado.celdaActiva = null;
});

// Sesión: salir y (admin) cambiar de equipo. El ingreso está en ingreso.html
elementos.botonSalir.addEventListener("click", salir);
elementos.selectorEquipo.addEventListener("change", () => cambiarEquipo(Number(elementos.selectorEquipo.value)));

// Solicitudes de los trabajadores: aprobar o rechazar
elementos.solicitudesPendientes.addEventListener("click", (evento) => {
  const boton = evento.target.closest("[data-solicitud-id]");
  if (boton) responderSolicitudLider(Number(boton.dataset.solicitudId), boton.dataset.accion === "aprobar");
});

// Préstamos: aprobar o rechazar (un solo escuchador para la lista)
elementos.prestamosRecibidos.addEventListener("click", (evento) => {
  const boton = evento.target.closest("[data-prestamo-id]");
  if (boton) responderPrestamo(Number(boton.dataset.prestamoId), boton.dataset.accion === "aprobar");
});

// Administración
elementos.adminEquipos.addEventListener("click", (evento) => {
  const boton = evento.target.closest("[data-equipo-id]");
  if (boton) verEquipo(Number(boton.dataset.equipoId));
});
elementos.formEquipo.addEventListener("submit", crearEquipo);
elementos.formTraslado.addEventListener("submit", trasladar);

// Personal y puestos
elementos.botonAgregarPersona.addEventListener("click", () => abrirDialogoPersona(null));
elementos.botonAgregarZona.addEventListener("click", () => abrirDialogoZona(null));
elementos.botonAgregarPuesto.addEventListener("click", () => abrirDialogoPuesto(null));
elementos.gestionBuscar.addEventListener("input", pintarPersonalGestion);
elementos.gestionInactivos.addEventListener("change", pintarPersonalGestion);
elementos.gestionPersonal.addEventListener("click", (evento) => {
  const boton = evento.target.closest("[data-persona-id]");
  if (boton) abrirDialogoPersona(Number(boton.dataset.personaId));
});
// En la lista de zonas hay dos tipos de botón: "Editar zona" y cada puesto
elementos.gestionZonas.addEventListener("click", (evento) => {
  const zona = evento.target.closest("[data-zona-id]");
  if (zona) return abrirDialogoZona(Number(zona.dataset.zonaId));
  const puesto = evento.target.closest("[data-puesto-id]");
  if (puesto) abrirDialogoPuesto(Number(puesto.dataset.puestoId));
});
// Horarios del equipo: la salida se recalcula mientras se escribe
elementos.formHorarios.addEventListener("input", () => {
  elementos.horariosError.textContent = "";
  elementos.horariosOk.textContent = "";
  actualizarSalidasHorarios();
});
elementos.formHorarios.addEventListener("submit", guardarHorarios);
elementos.formPersona.addEventListener("submit", guardarPersona);
elementos.formPersona.addEventListener("change", (evento) => {
  if (evento.target.name === "restriccion") actualizarCasillasPersona();
});
elementos.botonPersonaCancelar.addEventListener("click", () => elementos.dialogoPersona.close());
elementos.botonPersonaEstado.addEventListener("click", cambiarEstadoPersona);
elementos.formPuesto.addEventListener("submit", guardarPuesto);
elementos.botonPuestoCancelar.addEventListener("click", () => elementos.dialogoPuesto.close());
elementos.botonPuestoQuitar.addEventListener("click", quitarPuesto);
elementos.formZona.addEventListener("submit", guardarZona);
elementos.botonZonaCancelar.addEventListener("click", () => elementos.dialogoZona.close());
elementos.botonZonaQuitar.addEventListener("click", quitarZona);

/* ARRANQUE*/

if (typeof PERSONAL === "undefined") {
  // Sin personal.js la app funciona, pero el área de Limpieza queda sin personal
  console.warn("Falta js/personal.js: el área de Limpieza no tendrá personal. Copia personal.ejemplo.js como personal.js.");
}
llenarTiposAusencia(elementos.campoTipoAusencia); // formulario
llenarTiposAusencia(elementos.panelTipoAusencia); // panel del turno
// Los campos de hora conocen el horario de Comfama (lo usa el selector de hora del navegador)
for (const campo of [elementos.campoInicio, elementos.campoFin]) {
  campo.min = CONFIG.HORA_APERTURA;
  campo.max = CONFIG.HORA_CIERRE;
}
iniciarApp(); // con sesión entra; sin sesión manda a ingreso.html