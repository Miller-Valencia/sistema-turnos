/**
 * Página de ingreso (ingreso.html).
 * Si el correo y la contraseña están bien, guarda la sesión y pasa a la app (index.html).
 * Si ya había sesión en esta pestaña, pasa directo.
 */

const ingreso = {
  formulario: document.querySelector("#form-ingreso"),
  correo: document.querySelector("#ingreso-correo"),
  contrasena: document.querySelector("#ingreso-contrasena"),
  error: document.querySelector("#ingreso-error"),
  demo: document.querySelector("#ingreso-demo"),
  usuarios: document.querySelector("#ingreso-usuarios"),
  botonReiniciar: document.querySelector("#btn-reiniciar-demo"),
};

/**
 * Va a la página de cada rol: el colaborador a su horario; el líder y el admin a la app.
 * "replace" para que el botón "atrás" no vuelva a esta página.
 */
function irALaApp(usuario) {
  location.replace(usuario.rol === ROLES.COLABORADOR ? "mi-horario.html" : "index.html");
}

/** Modo demo: un botón por cada usuario de prueba (con backend, la lista llega vacía) */
function pintarUsuariosDePrueba() {
  const usuarios = api.usuariosDePrueba();
  ingreso.demo.hidden = usuarios.length === 0;
  ingreso.usuarios.replaceChildren(
    ...usuarios.map((usuario) => {
      const item = document.createElement("li");
      const boton = document.createElement("button");
      boton.type = "button";
      boton.className = "ingreso__usuario";
      boton.dataset.correo = usuario.correo;
      const nombre = document.createElement("strong");
      nombre.textContent = usuario.nombre;
      const rol = document.createElement("span");
      const roles = {
        [ROLES.ADMIN]: "Administrador · ve todos los equipos",
        [ROLES.LIDER]: "Líder",
        [ROLES.COLABORADOR]: "Colaborador · ve su horario",
      };
      rol.textContent = roles[usuario.rol];
      boton.append(nombre, rol);
      item.append(boton);
      return item;
    })
  );
}

/** "Ingresar": revisa el correo y la contraseña con la api */
async function manejarIngreso(evento) {
  evento.preventDefault();
  ingreso.error.textContent = "";
  let usuario;
  try {
    usuario = await api.iniciarSesion(ingreso.correo.value, ingreso.contrasena.value);
  } catch (error) {
    ingreso.error.textContent = error.message;
    return;
  }
  irALaApp(usuario);
}

/* EVENTOS */

ingreso.formulario.addEventListener("submit", manejarIngreso);
// Tocar un usuario de prueba llena el correo y pasa a la contraseña
ingreso.usuarios.addEventListener("click", (evento) => {
  const boton = evento.target.closest("[data-correo]");
  if (!boton) return;
  ingreso.correo.value = boton.dataset.correo;
  ingreso.contrasena.focus();
});
// Borrar lo programado en esta pestaña (por ejemplo, para empezar una prueba de cero)
ingreso.botonReiniciar.addEventListener("click", () => {
  api.reiniciarDemo();
  pintarUsuariosDePrueba(); // quita los líderes de equipos creados en la prueba
  ingreso.error.textContent = "";
  ingreso.correo.focus();
});

/* ARRANQUE */

(async () => {
  const usuario = await api.usuarioActual();
  if (usuario) {
    irALaApp(usuario); // ya había sesión en esta pestaña
    return;
  }
  pintarUsuariosDePrueba();
  ingreso.correo.focus();
})();
