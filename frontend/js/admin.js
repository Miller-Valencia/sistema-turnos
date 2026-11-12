/**
 * Administración (solo el admin): ver los equipos, crear un equipo con su líder
 * y trasladar personas de un equipo a otro.
 */

/** Dibuja toda la vista con los datos más recientes */
async function renderizarAdmin() {
  const [equipos, colaboradores] = await Promise.all([api.listarEquipos(), api.listarColaboradores()]);
  estado.equipos = equipos;
  llenarSelectorEquipos(); // por si hay un equipo nuevo

  pintarTablaEquipos();
  llenarOpcionesEquipos(elementos.equipoCopiar, "Empezar sin zonas ni puestos", "Copiar los de ");
  llenarOpcionesEquipos(elementos.trasladoDestino, "Selecciona el equipo…", "");
  llenarPersonasTraslado(colaboradores);
}

/** La tabla de equipos: nombre, líder, cuántas personas y un botón para ver su calendario */
function pintarTablaEquipos() {
  elementos.adminEquipos.replaceChildren(
    ...estado.equipos.map((equipo) => {
      const fila = document.createElement("tr");

      const nombre = document.createElement("th");
      nombre.scope = "row";
      nombre.textContent = equipo.nombre;
      if (equipo.id === estado.equipo.id) {
        const viendo = document.createElement("span");
        viendo.className = "etiqueta etiqueta--completo admin__viendo";
        viendo.textContent = "Viendo";
        nombre.append(" ", viendo);
      }

      const lider = document.createElement("td");
      lider.textContent = equipo.liderNombre;
      const cantidad = document.createElement("td");
      cantidad.textContent = equipo.cantidadPersonal;

      const acciones = document.createElement("td");
      const ver = document.createElement("button");
      ver.type = "button";
      ver.className = "boton boton--secundario boton--chico";
      ver.dataset.equipoId = equipo.id;
      ver.textContent = "Ver calendario";
      acciones.append(ver);

      fila.append(nombre, lider, cantidad, acciones);
      return fila;
    })
  );
}

/** Llena un selector con los equipos. La primera opción (vacía) lleva "textoVacio" */
function llenarOpcionesEquipos(selector, textoVacio, prefijo) {
  const vacia = document.createElement("option");
  vacia.value = "";
  vacia.textContent = textoVacio;
  selector.replaceChildren(
    vacia,
    ...estado.equipos.map((equipo) => {
      const opcion = document.createElement("option");
      opcion.value = equipo.id;
      opcion.textContent = `${prefijo}${equipo.nombre}`;
      return opcion;
    })
  );
}

/** Personas para trasladar, agrupadas por su equipo actual */
function llenarPersonasTraslado(colaboradores) {
  const vacia = document.createElement("option");
  vacia.value = "";
  vacia.textContent = "Selecciona a la persona…";
  const grupos = estado.equipos.map((equipo) => {
    const grupo = document.createElement("optgroup");
    grupo.label = equipo.nombre;
    for (const colaborador of colaboradores.filter((c) => c.equipoId === equipo.id)) {
      const opcion = document.createElement("option");
      opcion.value = colaborador.id;
      opcion.textContent = colaborador.nombre;
      grupo.append(opcion);
    }
    return grupo;
  });
  elementos.trasladoPersona.replaceChildren(vacia, ...grupos.filter((grupo) => grupo.children.length > 0));
}

/** "Ver calendario" de un equipo: el admin pasa a ver ese equipo */
async function verEquipo(equipoId) {
  location.hash = "#calendario";
  await cambiarEquipo(equipoId);
}

/** "Crear equipo" */
async function crearEquipo(evento) {
  evento.preventDefault();
  elementos.equipoError.textContent = "";

  const copiarPuestosDe = elementos.equipoCopiar.value ? Number(elementos.equipoCopiar.value) : null;
  let equipo;
  try {
    equipo = await api.crearEquipo({
      nombre: elementos.equipoNombre.value,
      liderNombre: elementos.equipoLider.value,
      liderCorreo: elementos.equipoCorreo.value,
      copiarPuestosDe,
    });
  } catch (error) {
    elementos.equipoError.textContent = error.message;
    return;
  }

  elementos.formEquipo.reset();
  await renderizarAdmin();
  await avisar({
    titulo: "Equipo creado",
    mensaje:
      `${equipo.nombre} ya existe y su líder puede entrar con su correo.\n` +
      "Para darle personal, trasládalo desde aquí.",
  });
}

/** "Trasladar": cambia a una persona de equipo */
async function trasladar(evento) {
  evento.preventDefault();
  elementos.trasladoError.textContent = "";

  const colaboradorId = Number(elementos.trasladoPersona.value);
  const destinoId = Number(elementos.trasladoDestino.value);
  if (!colaboradorId || !destinoId) {
    elementos.trasladoError.textContent = "Elige a la persona y el equipo al que pasa.";
    return;
  }

  const persona = elementos.trasladoPersona.selectedOptions[0].textContent;
  const origen = elementos.trasladoPersona.selectedOptions[0].parentElement.label;
  const destino = nombreEquipo(destinoId);
  const confirmado = await confirmar({
    titulo: "¿Trasladar a esta persona?",
    mensaje:
      `${persona} pasa de ${origen} a ${destino}.\n` +
      `Sus turnos anteriores se quedan en ${origen} y sus restricciones de puesto se borran.`,
    aceptar: "Trasladar",
  });
  if (!confirmado) return;

  try {
    await api.trasladarColaborador(colaboradorId, destinoId);
  } catch (error) {
    elementos.trasladoError.textContent = error.message;
    return;
  }

  // Si el admin está viendo uno de los dos equipos, su personal cambió
  await cambiarEquipo(estado.equipo.id);
  await avisar({ titulo: "Traslado hecho", mensaje: `${persona} ahora es de ${destino}.` });
}
