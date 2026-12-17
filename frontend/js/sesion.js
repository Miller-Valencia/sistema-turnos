/**
 * Sesión y navegación: entrar, salir, cambiar de equipo y mostrar la vista correcta.
 * El ingreso está en otra página (ingreso.html): si no hay sesión, se manda allá.
 */

/** ¿Quien entró es el administrador? */
function esAdmin() {
  return estado.usuario?.rol === ROLES.ADMIN;
}

/* ============================================================
   ENTRADA Y SALIDA
   ============================================================ */

/** Manda a la página de ingreso. "replace" para que el botón "atrás" no vuelva a la app */
function irAlIngreso() {
  location.replace("ingreso.html");
}

/** Abre la app para un usuario: el líder ve su equipo; el admin, el primero de la lista */
async function entrar(usuario) {
  estado.usuario = usuario;
  estado.equipos = await api.listarEquipos();
  pintarSesion();

  elementos.sesion.hidden = false;
  elementos.appPrincipal.hidden = false;

  const equipoId = esAdmin() ? estado.equipos[0]?.id : usuario.equipoId;
  await cambiarEquipo(equipoId);
}

/** "Salir": cierra la sesión y vuelve a la página de ingreso */
async function salir() {
  await api.cerrarSesion();
  irAlIngreso();
}

/** La barra de arriba: iniciales, nombre, rol y el equipo (el admin lo puede cambiar) */
function pintarSesion() {
  const { nombre, rol } = estado.usuario;
  elementos.sesionAvatar.textContent = obtenerIniciales(nombre);
  elementos.sesionNombre.textContent = nombre;
  elementos.sesionRol.textContent = rol === ROLES.ADMIN ? "Administrador" : "Líder";

  elementos.selectorEquipo.hidden = !esAdmin();
  elementos.nombreEquipo.hidden = esAdmin();
  elementos.menuAdmin.hidden = !esAdmin();
  llenarSelectorEquipos();
}

/** Opciones del selector de equipo del admin */
function llenarSelectorEquipos() {
  elementos.selectorEquipo.replaceChildren(
    ...estado.equipos.map((equipo) => {
      const opcion = document.createElement("option");
      opcion.value = equipo.id;
      opcion.textContent = equipo.nombre;
      return opcion;
    })
  );
  if (estado.equipo) elementos.selectorEquipo.value = estado.equipo.id;
}

/* ============================================================
   CAMBIAR DE EQUIPO
   ============================================================ */

/** Pide el equipo (con sus horarios), sus zonas, sus puestos y su personal activo, y los deja en "estado" */
async function cargarDatosEquipo(equipoId) {
  const [equipos, zonas, puestos, personal, apoyos] = await Promise.all([
    api.listarEquipos(), // otra vez: los horarios del equipo pudieron cambiar
    api.listarZonas(equipoId),
    api.listarPuestos(equipoId),
    api.listarColaboradores(equipoId),
    api.listarApoyos(equipoId),
  ]);
  estado.equipos = equipos;
  estado.equipo = estado.equipos.find((equipo) => equipo.id === equipoId);
  estado.zonas = zonas;
  estado.puestos = puestos;
  estado.personal = personal;
  estado.apoyos = apoyos;
  llenarPuestos(); // el formulario de turnos muestra los puestos de ESTE equipo
}

/** Cambia al equipo indicado y vuelve a dibujar la vista */
async function cambiarEquipo(equipoId) {
  await cargarDatosEquipo(equipoId);
  estado.visitantes = [];
  estado.asignaciones = new Map();

  elementos.selectorEquipo.value = equipoId;
  elementos.nombreEquipo.textContent = estado.equipo.nombre;

  // Los numeritos de "Solicitudes" y "Préstamos" en el menú
  await Promise.all([actualizarSolicitudes(), actualizarPrestamos()]);
  mostrarVista();
}

/** Después de agregar o cambiar personal, zonas, puestos u horarios: vuelve a pedir los datos y redibuja */
async function recargarEquipo() {
  await cargarDatosEquipo(estado.equipo.id);
  mostrarVista();
}

/* ============================================================
   NAVEGACIÓN ENTRE VISTAS
   ============================================================ */

/**
 * Muestra la vista que dice la dirección: "#tablero", "#prestamos", "#gestion", "#admin" o, si no, el calendario.
 * Se usa la dirección (el "#") para que al recargar la página se quede en la misma vista
 * y para que el botón "atrás" del navegador funcione.
 */
function mostrarVista() {
  if (!estado.equipo) return; // sin sesión no hay nada que mostrar

  const vistas = {
    calendario: elementos.vistaCalendario,
    tablero: elementos.vistaTablero,
    solicitudes: elementos.vistaSolicitudes,
    prestamos: elementos.vistaPrestamos,
    gestion: elementos.vistaGestion,
    admin: elementos.vistaAdmin,
  };
  let vista = location.hash.slice(1);
  // Una vista que no existe, o "admin" para quien no es admin, lleva al calendario
  if (!(vista in vistas) || (vista === "admin" && !esAdmin())) vista = "calendario";
  // Al ENTRAR al tablero (desde otra vista o al abrir la página) siempre se empieza en hoy.
  // Antes se quedaba con el día de cuando se abrió la página: si quedó abierta desde ayer, mostraba ayer
  if (vista === "tablero" && estado.vista !== "tablero") estado.diaTablero = hoySinHora();
  estado.vista = vista;

  for (const [nombre, seccion] of Object.entries(vistas)) seccion.hidden = nombre !== vista;

  for (const enlace of elementos.menu.querySelectorAll("[data-vista]")) {
    const activo = enlace.dataset.vista === vista;
    enlace.classList.toggle("menu__item--activo", activo);
    if (activo) enlace.setAttribute("aria-current", "page");
    else enlace.removeAttribute("aria-current");
  }

  if (vista === "tablero") cambiarDia(0); // el tablero carga la semana de SU día
  else if (vista === "calendario") renderizarCalendario();
  else if (vista === "solicitudes") renderizarSolicitudes();
  else if (vista === "prestamos") renderizarPrestamos();
  else if (vista === "gestion") renderizarGestion();
  else renderizarAdmin();
}

/** Al abrir la página: sin sesión va a ingreso.html; un colaborador va a su horario; los demás entran */
async function iniciarApp() {
  const usuario = await api.usuarioActual();
  if (!usuario) irAlIngreso();
  else if (usuario.rol === ROLES.COLABORADOR) location.replace("mi-horario.html"); // esta app es de líderes y admin
  else await entrar(usuario);
}
