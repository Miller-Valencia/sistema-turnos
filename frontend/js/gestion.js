/**
 * "Personal y puestos": el líder (o el admin) maneja su equipo sin tocar archivos.
 *  - Personal: agregar, editar nombre, correo y restricciones, desactivar o reactivar.
 *  - Zonas y puestos: crear, renombrar, marcar fijo, escribir actividades, quitar lo que no se usa.
 * Después de cada cambio se vuelven a pedir los datos del equipo (recargarEquipo en sesion.js).
 */

/** Texto sin tildes y en minúscula, para buscar "garcia" y encontrar "García" */
function sinTildes(texto) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Nombres de una lista de ids de puestos del equipo: "Hidrolavado, Trampa grasa" */
function nombresDePuestos(ids) {
  return ids.map((id) => buscarPuesto(id)?.nombre ?? "puesto quitado").join(", ");
}

/** "No puede: Hidrolavado" / "Solo: Líder" / "" */
function resumenRestriccion(persona) {
  if (persona.puestosPermitidos?.length) return `Solo: ${nombresDePuestos(persona.puestosPermitidos)}`;
  if (persona.puestosNoPermitidos?.length) return `No puede: ${nombresDePuestos(persona.puestosNoPermitidos)}`;
  return "";
}

/** Crea una etiqueta pequeña (chip) */
function crearChip(texto, variante) {
  const chip = document.createElement("span");
  chip.className = `chip chip--${variante}`;
  chip.textContent = texto;
  return chip;
}

/* ============================================================
   DIBUJAR LA VISTA
   ============================================================ */

/** Pide todo el personal (también el desactivado) y dibuja las dos tarjetas */
async function renderizarGestion() {
  const equipoPedido = estado.equipo;
  const personal = await api.listarColaboradores(equipoPedido.id, { incluirInactivos: true });
  if (equipoPedido !== estado.equipo) return; // cambió de equipo mientras esperaba
  estado.gestion.personal = personal;

  elementos.gestionDescripcion.textContent =
    `Equipo ${estado.equipo.nombre}: agrega o desactiva personas, sus restricciones y su correo, y organiza las zonas y los puestos.`;
  pintarPersonalGestion();
  pintarZonasGestion();
  pintarHorariosGestion();
}

/* ============================================================
   HORARIOS DEL EQUIPO
   ============================================================ */

/** La tabla: una fila por jornada, con la entrada de 8 h y la de 9 h (y la salida al lado) */
function pintarHorariosGestion() {
  elementos.horariosError.textContent = "";
  elementos.horariosFilas.replaceChildren(
    ...Object.keys(JORNADAS).map((jornada) => {
      const fila = document.createElement("tr");
      const nombre = document.createElement("th");
      nombre.scope = "row";
      nombre.className = `horarios-equipo__jornada horarios-equipo__jornada--${jornada.toLowerCase()}`;
      nombre.textContent = JORNADAS[jornada];
      fila.append(nombre);

      for (const horas of [CONFIG.HORAS_DIA_NORMAL, CONFIG.HORAS_DIA_LARGO]) {
        const celda = document.createElement("td");
        const campo = document.createElement("input");
        campo.type = "time";
        campo.className = "formulario__control horarios-equipo__entrada";
        campo.min = CONFIG.HORA_APERTURA;
        campo.max = CONFIG.HORA_CIERRE;
        campo.dataset.jornada = jornada;
        campo.dataset.horas = horas;
        campo.value = estado.equipo.horarios[jornada][horas].horaInicio;
        campo.setAttribute("aria-label", `Entrada de la jornada ${JORNADAS[jornada]} en días de ${horas} h`);
        const salida = document.createElement("span");
        salida.className = "horarios-equipo__salida";
        celda.append(campo, salida);
        fila.append(celda);
      }
      return fila;
    })
  );
  actualizarSalidasHorarios();
}

/** Al lado de cada entrada: "sale 2:30 p.m." (en rojo si se pasa del cierre) */
function actualizarSalidasHorarios() {
  for (const campo of elementos.horariosFilas.querySelectorAll("input[data-jornada]")) {
    const salida = campo.nextElementSibling;
    if (!campo.value) {
      salida.textContent = "";
      continue;
    }
    const fin = calcularSalida(campo.value, Number(campo.dataset.horas));
    salida.textContent = `sale ${formatearHora(fin)}`;
    salida.classList.toggle("horarios-equipo__salida--error", Boolean(fueraDeHorario(campo.value, fin)));
  }
}

/** "Guardar horarios" */
async function guardarHorarios(evento) {
  evento.preventDefault();
  elementos.horariosError.textContent = "";
  elementos.horariosOk.textContent = "";

  const entradas = {};
  for (const campo of elementos.horariosFilas.querySelectorAll("input[data-jornada]")) {
    entradas[campo.dataset.jornada] ??= {};
    entradas[campo.dataset.jornada][campo.dataset.horas] = campo.value;
  }
  try {
    await api.actualizarHorariosEquipo(estado.equipo.id, entradas);
  } catch (error) {
    elementos.horariosError.textContent = error.message;
    return;
  }
  await recargarEquipo(); // vuelve a pedir el equipo con sus horarios nuevos y redibuja
  elementos.horariosOk.textContent = "Horarios guardados. Ya salen al asignar un turno y en el generador.";
}

/** La lista de personas, según lo que se busque y si se muestran las desactivadas */
function pintarPersonalGestion() {
  const busqueda = sinTildes(elementos.gestionBuscar.value.trim());
  const verInactivos = elementos.gestionInactivos.checked;
  const activos = estado.gestion.personal.filter((p) => p.activo !== false);
  elementos.gestionPersonalCantidad.textContent = activos.length;

  const lista = estado.gestion.personal
    .filter((persona) => verInactivos || persona.activo !== false)
    .filter((persona) => !busqueda || sinTildes(persona.nombre).includes(busqueda))
    // Primero las activas; dentro de cada grupo, por nombre
    .sort((a, b) => (a.activo === false) - (b.activo === false) || a.nombre.localeCompare(b.nombre));

  if (lista.length === 0) {
    const vacio = document.createElement("li");
    vacio.className = "prestamos__vacio";
    vacio.textContent = busqueda ? "Nadie coincide con esa búsqueda." : "Este equipo todavía no tiene personal. Agrega la primera persona.";
    elementos.gestionPersonal.replaceChildren(vacio);
    return;
  }

  elementos.gestionPersonal.replaceChildren(
    ...lista.map((persona) => {
      const item = document.createElement("li");
      const boton = document.createElement("button");
      boton.type = "button";
      boton.className = persona.activo === false ? "gestion-fila gestion-fila--inactiva" : "gestion-fila";
      boton.dataset.personaId = persona.id;

      const texto = document.createElement("span");
      texto.className = "gestion-fila__texto";
      const nombre = document.createElement("strong");
      nombre.textContent = persona.nombre;
      const correo = document.createElement("span");
      correo.className = persona.correo ? "gestion-fila__detalle" : "gestion-fila__detalle gestion-fila__detalle--aviso";
      correo.textContent = persona.correo ?? "Sin correo: no podrá entrar a ver su horario";
      texto.append(nombre, correo);

      const chips = document.createElement("span");
      chips.className = "gestion-fila__chips";
      const restriccion = resumenRestriccion(persona);
      if (restriccion) chips.append(crearChip(restriccion, "restriccion"));
      if (persona.activo === false) chips.append(crearChip("Desactivada", "inactiva"));

      boton.append(crearAvatar(persona), texto, chips);
      boton.setAttribute("aria-label", `Editar a ${persona.nombre}`);
      item.append(boton);
      return item;
    })
  );
}

/** Cada zona con sus puestos */
function pintarZonasGestion() {
  if (estado.zonas.length === 0) {
    const vacio = document.createElement("p");
    vacio.className = "prestamos__vacio";
    vacio.textContent = 'Este equipo no tiene zonas. Empieza con "Agregar zona" y luego agrega sus puestos.';
    elementos.gestionZonas.replaceChildren(vacio);
    return;
  }

  elementos.gestionZonas.replaceChildren(
    ...estado.zonas.map((zona) => {
      const puestos = estado.puestos.filter((p) => p.zonaId === zona.id);
      const bloque = document.createElement("section");
      bloque.className = "gestion-zona";

      const encabezado = document.createElement("div");
      encabezado.className = "gestion-zona__encabezado";
      const nombre = document.createElement("strong");
      nombre.textContent = zona.nombre;
      const cantidad = document.createElement("span");
      cantidad.className = "gestion-zona__cantidad";
      cantidad.textContent = puestos.length === 1 ? "1 puesto" : `${puestos.length} puestos`;
      const editar = document.createElement("button");
      editar.type = "button";
      editar.className = "boton boton--secundario boton--chico";
      editar.dataset.zonaId = zona.id;
      editar.textContent = "Editar zona";
      encabezado.append(nombre, cantidad, editar);

      const lista = document.createElement("ul");
      lista.className = "gestion-zona__puestos";
      if (puestos.length === 0) {
        const vacio = document.createElement("li");
        vacio.className = "gestion-zona__vacio";
        vacio.textContent = "Sin puestos todavía.";
        lista.append(vacio);
      }
      for (const puesto of puestos) {
        const item = document.createElement("li");
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "gestion-puesto";
        boton.dataset.puestoId = puesto.id;
        const nombrePuesto = document.createElement("span");
        nombrePuesto.className = "gestion-puesto__nombre";
        nombrePuesto.textContent = puesto.nombre;
        const chips = document.createElement("span");
        chips.className = "gestion-fila__chips";
        if (puesto.fijo) chips.append(crearChip("Fijo", "fijo"));
        const actividades = puesto.actividades?.length ?? 0;
        chips.append(
          crearChip(actividades === 0 ? "Sin actividades" : `${actividades} actividad${actividades === 1 ? "" : "es"}`, actividades ? "neutro" : "vacio")
        );
        boton.append(nombrePuesto, chips);
        boton.setAttribute("aria-label", `Editar el puesto ${puesto.nombre}`);
        item.append(boton);
        lista.append(item);
      }

      bloque.append(encabezado, lista);
      return bloque;
    })
  );
}

/* ============================================================
   PERSONA
   ============================================================ */

/** Abre la ventana de persona: vacía para agregar, o con sus datos para editar */
function abrirDialogoPersona(personaId) {
  const persona = estado.gestion.personal.find((p) => p.id === personaId) ?? null;
  estado.gestion.personaId = persona?.id ?? null;

  elementos.formPersona.reset();
  elementos.personaError.textContent = "";
  elementos.personaTitulo.textContent = persona ? "Editar persona" : "Agregar persona";
  elementos.personaSubtitulo.textContent = `Equipo ${estado.equipo.nombre}`;
  elementos.personaNombre.value = persona?.nombre ?? "";
  elementos.personaCorreo.value = persona?.correo ?? "";

  // Tipo de restricción y casillas marcadas
  const marcados = new Set(
    persona?.puestosPermitidos?.length
      ? persona.puestosPermitidos
      : persona?.puestosNoPermitidos ?? []
  );
  const tipo = persona?.puestosPermitidos?.length ? "SOLO_PUEDE" : persona?.puestosNoPermitidos?.length ? "NO_PUEDE" : "NINGUNA";
  elementos.formPersona.elements.restriccion.value = tipo;
  llenarCasillasPuestos(marcados);
  actualizarCasillasPersona();

  // Desactivar / reactivar: solo al editar
  elementos.botonPersonaEstado.hidden = !persona;
  if (persona) elementos.botonPersonaEstado.textContent = persona.activo === false ? "Reactivar" : "Desactivar";

  elementos.dialogoPersona.showModal();
  elementos.personaNombre.focus();
}

/** Una casilla por puesto del equipo, agrupadas por zona */
function llenarCasillasPuestos(marcados) {
  elementos.personaPuestos.replaceChildren(
    ...estado.zonas
      .filter((zona) => estado.puestos.some((p) => p.zonaId === zona.id))
      .map((zona) => {
        const grupo = document.createElement("fieldset");
        grupo.className = "gestion__grupo-casillas";
        const titulo = document.createElement("legend");
        titulo.textContent = zona.nombre;
        grupo.append(titulo);
        for (const puesto of estado.puestos.filter((p) => p.zonaId === zona.id)) {
          const etiqueta = document.createElement("label");
          etiqueta.className = "gestion__check";
          const casilla = document.createElement("input");
          casilla.type = "checkbox";
          casilla.value = puesto.id;
          casilla.checked = marcados.has(puesto.id);
          etiqueta.append(casilla, ` ${puesto.nombre}${puesto.fijo ? " (fijo)" : ""}`);
          grupo.append(etiqueta);
        }
        return grupo;
      })
  );
}

/** Las casillas solo se ven si hay restricción */
function actualizarCasillasPersona() {
  elementos.personaPuestos.hidden = elementos.formPersona.elements.restriccion.value === "NINGUNA";
}

/** "Guardar" persona */
async function guardarPersona(evento) {
  evento.preventDefault();
  elementos.personaError.textContent = "";

  const tipo = elementos.formPersona.elements.restriccion.value;
  const ids = [...elementos.personaPuestos.querySelectorAll("input:checked")].map((casilla) => Number(casilla.value));
  if (tipo !== "NINGUNA" && ids.length === 0) {
    elementos.personaError.textContent = 'Marca al menos un puesto, o elige "Ninguna".';
    return;
  }
  const datosPersona = {
    nombre: elementos.personaNombre.value,
    correo: elementos.personaCorreo.value,
    puestosPermitidos: tipo === "SOLO_PUEDE" ? ids : [],
    puestosNoPermitidos: tipo === "NO_PUEDE" ? ids : [],
  };

  try {
    if (estado.gestion.personaId) await api.actualizarColaborador(estado.gestion.personaId, datosPersona);
    else await api.crearColaborador(estado.equipo.id, datosPersona);
  } catch (error) {
    elementos.personaError.textContent = error.message;
    return;
  }
  elementos.dialogoPersona.close();
  await recargarEquipo();
}

/** "Desactivar" (ya no trabaja aquí) o "Reactivar" */
async function cambiarEstadoPersona() {
  const persona = estado.gestion.personal.find((p) => p.id === estado.gestion.personaId);
  const activar = persona.activo === false;

  const confirmado = await confirmar(
    activar
      ? {
          titulo: "¿Reactivar a esta persona?",
          mensaje: `${persona.nombre} vuelve a aparecer en el calendario y se puede programar.`,
          aceptar: "Reactivar",
        }
      : {
          titulo: "¿Desactivar a esta persona?",
          mensaje:
            `${persona.nombre} ya no aparecerá en el calendario ni se podrá programar.\n` +
            "Sus turnos anteriores se conservan. Puedes reactivarla cuando quieras.",
          aceptar: "Desactivar",
          peligro: true,
        }
  );
  if (!confirmado) return;

  try {
    await api.cambiarEstadoColaborador(persona.id, activar);
  } catch (error) {
    elementos.personaError.textContent = error.message;
    return;
  }
  elementos.dialogoPersona.close();
  await recargarEquipo();
}

/* ============================================================
   PUESTO
   ============================================================ */

/** Abre la ventana de puesto: vacía para agregar, o con sus datos para editar */
async function abrirDialogoPuesto(puestoId) {
  if (estado.zonas.length === 0) {
    await avisar({ titulo: "Primero crea una zona", mensaje: "Cada puesto pertenece a una zona. Crea la zona y luego sus puestos." });
    return;
  }
  const puesto = estado.puestos.find((p) => p.id === puestoId) ?? null;
  estado.gestion.puestoId = puesto?.id ?? null;

  elementos.formPuesto.reset();
  elementos.puestoError.textContent = "";
  elementos.puestoTitulo.textContent = puesto ? "Editar puesto" : "Agregar puesto";
  elementos.puestoZona.replaceChildren(
    ...estado.zonas.map((zona) => {
      const opcion = document.createElement("option");
      opcion.value = zona.id;
      opcion.textContent = zona.nombre;
      return opcion;
    })
  );
  if (puesto) {
    elementos.puestoNombre.value = puesto.nombre;
    elementos.puestoZona.value = puesto.zonaId;
    elementos.puestoFijo.checked = Boolean(puesto.fijo);
    elementos.puestoActividades.value = (puesto.actividades ?? []).join("\n");
  }
  elementos.botonPuestoQuitar.hidden = !puesto;

  elementos.dialogoPuesto.showModal();
  elementos.puestoNombre.focus();
}

/** "Guardar" puesto */
async function guardarPuesto(evento) {
  evento.preventDefault();
  elementos.puestoError.textContent = "";
  const datosPuesto = {
    nombre: elementos.puestoNombre.value,
    zonaId: Number(elementos.puestoZona.value),
    fijo: elementos.puestoFijo.checked,
    actividades: elementos.puestoActividades.value.split("\n"), // una por línea
  };

  try {
    if (estado.gestion.puestoId) await api.actualizarPuesto(estado.gestion.puestoId, datosPuesto);
    else await api.crearPuesto(estado.equipo.id, datosPuesto);
  } catch (error) {
    elementos.puestoError.textContent = error.message;
    return;
  }
  elementos.dialogoPuesto.close();
  await recargarEquipo();
}

/** "Quitar" puesto (solo si nunca se usó) */
async function quitarPuesto() {
  const puesto = buscarPuesto(estado.gestion.puestoId);
  const confirmado = await confirmar({
    titulo: "¿Quitar este puesto?",
    mensaje: `${puesto.nombre} desaparece del equipo. Si alguien tenía una restricción con este puesto, se le borra.`,
    aceptar: "Quitar",
    peligro: true,
  });
  if (!confirmado) return;

  try {
    await api.eliminarPuesto(puesto.id);
  } catch (error) {
    elementos.puestoError.textContent = error.message;
    return;
  }
  elementos.dialogoPuesto.close();
  await recargarEquipo();
}

/* ============================================================
   ZONA
   ============================================================ */

/** Abre la ventana de zona: vacía para agregar, o con su nombre para renombrar */
function abrirDialogoZona(zonaId) {
  const zona = estado.zonas.find((z) => z.id === zonaId) ?? null;
  estado.gestion.zonaId = zona?.id ?? null;

  elementos.formZona.reset();
  elementos.zonaError.textContent = "";
  elementos.zonaTitulo.textContent = zona ? "Editar zona" : "Agregar zona";
  elementos.zonaNombre.value = zona?.nombre ?? "";
  // "Quitar" solo para una zona sin puestos
  elementos.botonZonaQuitar.hidden = !zona || estado.puestos.some((p) => p.zonaId === zona.id);

  elementos.dialogoZona.showModal();
  elementos.zonaNombre.focus();
}

/** "Guardar" zona */
async function guardarZona(evento) {
  evento.preventDefault();
  elementos.zonaError.textContent = "";
  try {
    if (estado.gestion.zonaId) await api.renombrarZona(estado.gestion.zonaId, elementos.zonaNombre.value);
    else await api.crearZona(estado.equipo.id, elementos.zonaNombre.value);
  } catch (error) {
    elementos.zonaError.textContent = error.message;
    return;
  }
  elementos.dialogoZona.close();
  await recargarEquipo();
}

/** "Quitar" zona vacía */
async function quitarZona() {
  try {
    await api.eliminarZona(estado.gestion.zonaId);
  } catch (error) {
    elementos.zonaError.textContent = error.message;
    return;
  }
  elementos.dialogoZona.close();
  await recargarEquipo();
}
