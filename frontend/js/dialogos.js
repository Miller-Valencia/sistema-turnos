/**
 * Ventanas de aviso y confirmación con el estilo de la app
 * (reemplazan a alert() y confirm() del navegador).
 *
 * Como un <dialog> no detiene el programa (confirm() sí), estas funciones
 * devuelven una PROMESA: se usan con await y esperan a que la persona responda.
 *
 *   if (!(await confirmar({ titulo: "¿Seguro?", mensaje: "..." }))) return;
 *   await avisar({ titulo: "Listo", mensaje: "..." });
 */

const ventana = {
  dialogo: document.querySelector("#dialogo-mensaje"),
  icono: document.querySelector("#mensaje-icono"),
  titulo: document.querySelector("#mensaje-titulo"),
  texto: document.querySelector("#mensaje-texto"),
  botonCancelar: document.querySelector("#mensaje-cancelar"),
  botonAceptar: document.querySelector("#mensaje-aceptar"),
};

/** Íconos según el tipo de mensaje */
const ICONOS_MENSAJE = Object.freeze({ pregunta: "?", error: "!", info: "i" });

/**
 * Muestra la ventana y devuelve una promesa que se cumple al cerrarla
 * con el valor del botón presionado ("si", "no", o "" si fue con Esc).
 */
function abrirVentana({ titulo, mensaje, tipo, aceptar, cancelar, peligro }) {
  ventana.dialogo.className = `dialogo dialogo--mensaje dialogo--${tipo}`;
  ventana.icono.textContent = ICONOS_MENSAJE[tipo];
  ventana.titulo.textContent = titulo;
  ventana.texto.textContent = mensaje;

  ventana.botonAceptar.textContent = aceptar;
  ventana.botonAceptar.className = peligro ? "boton boton--peligro-lleno" : "boton boton--primario";
  ventana.botonCancelar.hidden = !cancelar;
  if (cancelar) ventana.botonCancelar.textContent = cancelar;

  ventana.dialogo.returnValue = "";
  ventana.dialogo.showModal();
  // Foco en el botón seguro: en una confirmación peligrosa, "Cancelar"
  (peligro && cancelar ? ventana.botonCancelar : ventana.botonAceptar).focus();

  return new Promise((resolver) => {
    ventana.dialogo.addEventListener("close", () => resolver(ventana.dialogo.returnValue), { once: true });
  });
}

/** Pregunta algo. Devuelve true si aceptan; false si cancelan o presionan Esc */
async function confirmar({ titulo, mensaje, aceptar = "Aceptar", cancelar = "Cancelar", peligro = false }) {
  const respuesta = await abrirVentana({ titulo, mensaje, tipo: "pregunta", aceptar, cancelar, peligro });
  return respuesta === "si";
}

/** Muestra un mensaje con un solo botón. tipo: "info" o "error" */
async function avisar({ titulo, mensaje, tipo = "info" }) {
  await abrirVentana({ titulo, mensaje, tipo, aceptar: "Entendido", cancelar: null, peligro: false });
}
