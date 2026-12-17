/**
 * Estado de la app y elementos del HTML.
 * Lo comparten todos los demás archivos (se carga primero, ver index.html).
 */

/** Lo que cambia mientras se usa la app */
const estado = {
  // Quién entró y qué equipo se está viendo (el líder ve el suyo; el admin elige)
  usuario: null, // { id, nombre, correo, rol, equipoId }
  equipos: [], // todos los equipos { id, nombre, liderNombre, cantidadPersonal }
  equipo: null, // el equipo que se está viendo
  // Datos del equipo que se está viendo (llegan de api.js al cambiar de equipo)
  zonas: [],
  puestos: [],
  personal: [], // personal ACTUAL del equipo
  apoyos: [], // cupos de apoyo (empresa tercera): una fila del calendario, sin límite de horas
  visitantes: [], // personas de otros equipos con asignaciones de este equipo en la semana (préstamos, traslados)
  prestamos: { recibidos: [], enviados: [] },
  solicitudes: [], // las solicitudes de los trabajadores del equipo
  publicacion: null, // la última versión publicada de la semana visible (o null)
  // Pantalla "Personal y puestos": todo el personal (también el desactivado) y lo que se está editando
  gestion: { personal: [], personaId: null, puestoId: null, zonaId: null },

  lunes: obtenerLunes(new Date()),
  dias: [], // las 7 fechas de la semana visible
  filtro: "TODOS", // "TODOS", "AM", "DIA" o "PM"
  celdaActiva: null, // { personaId, fecha } de la celda que se está editando
  asignaciones: new Map(), // asignaciones de la semana visible, por claveAsignacion()
  borrador: null, // { asignaciones, lunes } de la semana generada, mientras se revisa
  panel: null, // { personaId, fecha, turno, ausente, tipoAusencia } del turno abierto en el panel de detalle
  vista: null, // "calendario", "tablero", "prestamos", "gestion" o "admin" (null hasta mostrar la primera)
  diaTablero: new Date(new Date().setHours(0, 0, 0, 0)), // el día del tablero: vuelve a hoy cada vez que se entra al tablero
  tableroMostrabaHoy: false, // ¿el tablero estaba mostrando el día de hoy? (para cambiar de día a medianoche)
};

/** Elementos del HTML que vamos a usar (se buscan una sola vez) */
const elementos = {
  // Barra de arriba: usuario y equipo
  appPrincipal: document.querySelector("#app-principal"),
  sesion: document.querySelector("#sesion"),
  selectorEquipo: document.querySelector("#selector-equipo"),
  nombreEquipo: document.querySelector("#nombre-equipo"),
  sesionAvatar: document.querySelector("#sesion-avatar"),
  sesionNombre: document.querySelector("#sesion-nombre"),
  sesionRol: document.querySelector("#sesion-rol"),
  botonSalir: document.querySelector("#btn-salir"),

  menu: document.querySelector(".menu"),
  menuAdmin: document.querySelector("#menu-admin"),
  menuPrestamosPendientes: document.querySelector("#menu-prestamos-pendientes"),
  menuSolicitudesPendientes: document.querySelector("#menu-solicitudes-pendientes"),
  vistaSolicitudes: document.querySelector("#vista-solicitudes"),
  solicitudesPendientes: document.querySelector("#solicitudes-pendientes"),
  solicitudesPendientesCantidad: document.querySelector("#solicitudes-pendientes-cantidad"),
  solicitudesOtras: document.querySelector("#solicitudes-otras"),
  vistaCalendario: document.querySelector("#vista-calendario"),
  vistaTablero: document.querySelector("#vista-tablero"),
  vistaPrestamos: document.querySelector("#vista-prestamos"),
  vistaAdmin: document.querySelector("#vista-admin"),
  vistaGestion: document.querySelector("#vista-gestion"),

  // Personal y puestos
  gestionDescripcion: document.querySelector("#gestion-descripcion"),
  gestionPersonal: document.querySelector("#gestion-personal"),
  gestionPersonalCantidad: document.querySelector("#gestion-personal-cantidad"),
  gestionBuscar: document.querySelector("#gestion-buscar"),
  gestionInactivos: document.querySelector("#gestion-inactivos"),
  gestionZonas: document.querySelector("#gestion-zonas"),
  formHorarios: document.querySelector("#form-horarios"),
  horariosFilas: document.querySelector("#horarios-equipo-filas"),
  horariosError: document.querySelector("#horarios-error"),
  horariosOk: document.querySelector("#horarios-ok"),
  botonAgregarPersona: document.querySelector("#btn-agregar-persona"),
  botonAgregarZona: document.querySelector("#btn-agregar-zona"),
  botonAgregarPuesto: document.querySelector("#btn-agregar-puesto"),

  dialogoPersona: document.querySelector("#dialogo-persona"),
  formPersona: document.querySelector("#form-persona"),
  personaTitulo: document.querySelector("#persona-titulo"),
  personaSubtitulo: document.querySelector("#persona-subtitulo"),
  personaNombre: document.querySelector("#persona-nombre"),
  personaCorreo: document.querySelector("#persona-correo"),
  personaPuestos: document.querySelector("#persona-puestos"),
  personaError: document.querySelector("#persona-error"),
  botonPersonaCancelar: document.querySelector("#btn-persona-cancelar"),
  botonPersonaEstado: document.querySelector("#btn-persona-estado"),

  dialogoPuesto: document.querySelector("#dialogo-puesto"),
  formPuesto: document.querySelector("#form-puesto"),
  puestoTitulo: document.querySelector("#puesto-titulo"),
  puestoNombre: document.querySelector("#puesto-nombre"),
  puestoZona: document.querySelector("#puesto-zona"),
  puestoFijo: document.querySelector("#puesto-fijo"),
  puestoActividades: document.querySelector("#puesto-actividades"),
  puestoError: document.querySelector("#puesto-error"),
  botonPuestoCancelar: document.querySelector("#btn-puesto-cancelar"),
  botonPuestoQuitar: document.querySelector("#btn-puesto-quitar"),

  dialogoZona: document.querySelector("#dialogo-zona"),
  formZona: document.querySelector("#form-zona"),
  zonaTitulo: document.querySelector("#zona-titulo"),
  zonaNombre: document.querySelector("#zona-nombre"),
  zonaError: document.querySelector("#zona-error"),
  botonZonaCancelar: document.querySelector("#btn-zona-cancelar"),
  botonZonaQuitar: document.querySelector("#btn-zona-quitar"),

  // Préstamos
  prestamosRecibidos: document.querySelector("#prestamos-recibidos"),
  prestamosRecibidosCantidad: document.querySelector("#prestamos-recibidos-cantidad"),
  prestamosEnviados: document.querySelector("#prestamos-enviados"),

  // Administración
  adminEquipos: document.querySelector("#admin-equipos"),
  formEquipo: document.querySelector("#form-equipo"),
  equipoNombre: document.querySelector("#equipo-nombre"),
  equipoLider: document.querySelector("#equipo-lider"),
  equipoCorreo: document.querySelector("#equipo-correo"),
  equipoCopiar: document.querySelector("#equipo-copiar"),
  equipoError: document.querySelector("#equipo-error"),
  formTraslado: document.querySelector("#form-traslado"),
  trasladoPersona: document.querySelector("#traslado-persona"),
  trasladoDestino: document.querySelector("#traslado-destino"),
  trasladoError: document.querySelector("#traslado-error"),

  tableroTitulo: document.querySelector("#titulo-tablero"),
  tableroFecha: document.querySelector("#tablero-fecha"),
  botonDiaAnterior: document.querySelector("#btn-dia-anterior"),
  botonDiaHoy: document.querySelector("#btn-dia-hoy"),
  botonDiaSiguiente: document.querySelector("#btn-dia-siguiente"),
  tableroIndicadores: document.querySelector("#tablero-indicadores"),
  tableroJornadas: document.querySelector("#tablero-jornadas"),
  tableroSinCubrir: document.querySelector("#tablero-sin-cubrir"),
  tableroSinCubrirCantidad: document.querySelector("#tablero-sin-cubrir-cantidad"),
  tableroNoTrabajan: document.querySelector("#tablero-no-trabajan"),

  encabezado: document.querySelector("#encabezado-calendario"),
  cuerpo: document.querySelector("#cuerpo-calendario"),
  rango: document.querySelector("#rango-semana"),
  botonAnterior: document.querySelector("#btn-semana-anterior"),
  botonSiguiente: document.querySelector("#btn-semana-siguiente"),
  botonGenerar: document.querySelector("#btn-generar-semana"),
  botonPublicar: document.querySelector("#btn-publicar"),
  estadoPublicacion: document.querySelector("#estado-publicacion"),
  dialogoGenerar: document.querySelector("#dialogo-generar"),
  generarSubtitulo: document.querySelector("#generar-subtitulo"),
  generarTotales: document.querySelector("#generar-totales"),
  generarAvisosTitulo: document.querySelector("#generar-avisos-titulo"),
  generarAvisos: document.querySelector("#generar-avisos"),
  generarHorarios: document.querySelector("#generar-horarios"),
  botonGenerarGuardar: document.querySelector("#btn-generar-guardar"),
  botonGenerarCancelar: document.querySelector("#btn-generar-cancelar"),
  filtros: document.querySelector(".filtros"),
  contadores: document.querySelector("#contadores"),

  resumenSinCubrir: document.querySelector("#resumen-sin-cubrir"),
  resumenDisponibles: document.querySelector("#resumen-disponibles"),
  resumenMeta: document.querySelector("#resumen-meta"),
  resumenHoras: document.querySelector("#resumen-horas"),
  resumenReglas: document.querySelector("#resumen-reglas"),

  panel: document.querySelector("#panel-turno"),
  panelTitulo: document.querySelector("#panel-titulo"),
  panelFecha: document.querySelector("#panel-fecha"),
  panelPersona: document.querySelector("#panel-persona"),
  panelTarjeta: document.querySelector("#panel-tarjeta"),
  panelActividades: document.querySelector("#panel-lista-actividades"),
  panelHorario: document.querySelector("#panel-horario"),
  panelJornada: document.querySelector("#panel-jornada"),
  panelAcciones: document.querySelector("#panel-acciones"),
  panelReemplazo: document.querySelector("#panel-reemplazo"),
  panelReemplazoAyuda: document.querySelector("#panel-reemplazo-ayuda"),
  panelCandidatos: document.querySelector("#panel-candidatos"),
  panelPrestamo: document.querySelector("#panel-prestamo"),
  panelPrestables: document.querySelector("#panel-prestables"),
  panelReglas: document.querySelector("#panel-reglas"),
  botonPanelCerrar: document.querySelector("#btn-panel-cerrar"),
  botonPanelCambiar: document.querySelector("#btn-panel-cambiar"),
  botonPanelReemplazo: document.querySelector("#btn-panel-reemplazo"),
  botonPanelAusencia: document.querySelector("#btn-panel-ausencia"),
  panelAusencia: document.querySelector("#panel-ausencia"),
  panelAusenciaAyuda: document.querySelector("#panel-ausencia-ayuda"),
  panelTipoAusencia: document.querySelector("#panel-tipo-ausencia"),
  panelAusenciaError: document.querySelector("#panel-ausencia-error"),
  botonAusenciaCancelar: document.querySelector("#btn-ausencia-cancelar"),
  botonAusenciaConfirmar: document.querySelector("#btn-ausencia-confirmar"),

  dialogo: document.querySelector("#dialogo-turno"),
  formulario: document.querySelector("#form-turno"),
  subtitulo: document.querySelector("#dialogo-subtitulo"),
  grupoTipoDia: document.querySelector("#grupo-tipo-dia"),
  camposApoyo: document.querySelector("#campos-apoyo"),
  campoNombreApoyo: document.querySelector("#campo-nombre-apoyo"),
  camposTurno: document.querySelector("#campos-turno"),
  campoPuesto: document.querySelector("#campo-puesto"),
  campoInicio: document.querySelector("#campo-inicio"),
  campoFin: document.querySelector("#campo-fin"),
  campoHoras: document.querySelector("#campo-horas"),
  horariosRapidos: document.querySelector("#horarios-rapidos"),
  camposAusencia: document.querySelector("#campos-ausencia"),
  campoTipoAusencia: document.querySelector("#campo-tipo-ausencia"),
  mensajeError: document.querySelector("#formulario-error"),
  titulo: document.querySelector("#dialogo-titulo"),
  botonCancelar: document.querySelector("#btn-cancelar"),
  botonEliminar: document.querySelector("#btn-eliminar"),
};
