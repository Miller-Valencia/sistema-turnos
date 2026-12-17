# Plan del sistema de turnos

Lo que falta para pasar de la demo (todo en el navegador) a una app real con backend.
Se va marcando a medida que avanzamos. Última actualización: 17 de diciembre de 2026.

## Decisiones pendientes

- [ ] **Solicitudes: ¿borrador o publicado?** El colaborador pide cambios mirando lo PUBLICADO,
      pero la api revisa y aplica sobre el BORRADOR del líder. Hay que decidir cuál manda.
- [ ] **Límite de horas por persona.** La api admite 16, 24, 32, 36 o 42 h por persona, pero
      no hay pantalla para cambiarlo y el generador, el panel de reemplazos y las reglas usan
      siempre 42 h. Decidir si se usa (y entonces arreglar esos tres) o se quita.

## Fase 1: revisión y arreglos del frontend ✅

- [x] Apoyos de empresa tercera: filas de apoyo en el calendario (2 fijas + agregar/quitar)
- [x] Revisión completa de la app y arreglo de 7 errores, cada uno con su prueba

## Fase 2: endurecer las reglas de la API ✅

- [x] `guardarAsignacion` revisa todo lo que revisaba el formulario: puesto del equipo,
      restricciones, horario válido y dentro de Comfama, tipo de día, tipo de ausencia y fecha.
      Guarda solo los campos conocidos.
- [x] `solicitarPrestamo` revisa fecha, horario, puesto, que la persona esté activa y libre ese día
- [x] `crearEquipo` revisa el correo del líder contra TODOS (admin, líderes y colaboradores)
      y que exista el equipo del que se copian los puestos
- [x] `guardarAsignaciones` (lote): el borrador de la semana se guarda todo o nada
- [x] Pruebas de cada regla (`pruebas/api.test.js`): son la lista de lo que el backend debe cumplir

## Fase 3: construir el backend (Spring Boot + PostgreSQL)

Lo escribe Miller; Claude guía paso a paso y revisa.

- [x] Diseño de tablas (aprobado el 17 dic 2026). 13 tablas: equipo, horario_equipo, zona,
      puesto, actividad_puesto, colaborador (con `es_apoyo` y `horas_semanales`),
      restriccion_puesto, usuario (separado de colaborador: quien entra a la app),
      asignacion (única por colaborador + fecha), publicacion, publicacion_asignacion (copia,
      sin llaves foráneas obligatorias), solicitud (`antes` en jsonb) y prestamo
- [ ] Entidades JPA y repositorios, en este orden: equipo → zona → puesto → colaborador →
      usuario → asignación → el resto
- [ ] Servicios con las reglas (copiar las de `api.js`; las pruebas dicen cuáles son)
- [ ] Controladores con las mismas rutas que están comentadas en `api.js` (p. ej. `GET /equipos`)
- [ ] `guardarAsignaciones` como transacción (`@Transactional`)
- [ ] Autenticación real: contraseña cifrada (BCrypt), roles ADMIN / LIDER / COLABORADOR
- [ ] CORS para el frontend
- [ ] Perfil de desarrollo con valores por defecto y perfil de pruebas (H2 o Testcontainers)
- [ ] En `api.js`: cuando `CONFIG.API_URL` tenga valor, usar `fetch`; el modo demo queda para pruebas

## Fase 4: orden y seguridad

- [ ] **Cambiar la contraseña de la base de datos**: está escrita sin cifrar en
      `Backend/.idea/workspace.xml` (configuración de ejecución de IntelliJ). Git lo ignora,
      pero viaja en los zips. Mejor ponerla en un archivo `.env` (ya ignorado) o en las
      variables de entorno de Windows.
- [ ] **Respaldos**: `respaldos/sistema-turnos-respaldo.zip` trae `personal.js` (nombres reales)
      y el otro zip trae archivos `.idea/workspace.xml`. No compartirlos; para un zip que se
      vaya a enviar usar `git archive -o turnos.zip HEAD` (solo lleva lo que está en git).
- [x] `.gitignore` revisado: ignora `personal.js`, `.idea`, `target/`, `.env` y `.vscode`
- [ ] Agregar `frontend/.claude/` al `.gitignore` (configuración local de la vista previa)
- [ ] README con cómo correr todo (cuando exista el backend)
