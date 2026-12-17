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

Lo escribe Miller; Claude guía paso a paso y revisa. Se trabaja en la rama `backend`;
`main` siempre tiene la demo funcionando.

### Arquitectura: por capas, servicios con interfaz + `Impl` (acordado el 17 dic 2026)

```
co.comfama.turnos
├── controller/        EquipoController              recibe la petición HTTP y responde
├── service/           EquipoService (interfaz)      el contrato: qué se puede hacer
│   └── impl/          EquipoServiceImpl             las REGLAS (las de api.js)
├── repository/        EquipoRepository              solo habla con la base de datos
├── entity/            Equipo                        las 13 tablas
│   └── enums/         TipoDia, Rol, EstadoSolicitud... los valores fijos (guardados como texto)
├── dto/               EquipoRequest, EquipoResponse lo que entra y sale por la API
├── exception/         ReglaNegocioException, manejador global de errores
├── security/          SeguridadConfig (rutas y roles), PasswordConfig (BCrypt),
│                      UsuarioDetallesService (busca usuario por correo), UsuarioAutenticado
└── config/            CorsConfig
```

**Contraseñas:** se guarda solo el hash BCrypt en `usuario.contrasena_hash`; se comparan con
`passwordEncoder.matches(...)` y nunca salen en un DTO. La dependencia `spring-boot-starter-security`
se agrega al llegar a `Usuario` y al login: antes bloquearía todas las rutas (401) y estorbaría para probar.

Recorrido de una petición:
`Controller → Service (interfaz) → ServiceImpl → Repository → PostgreSQL`

| Capa | Hace | Nunca hace |
|---|---|---|
| Controller | Recibe la petición, revisa el formato (`@Valid`), llama al servicio y devuelve un DTO | Reglas de negocio |
| ServiceImpl | Todas las reglas, con `@Transactional`. Si una falla, lanza `ReglaNegocioException` (el `errorApi` de Java) | Hablar de HTTP |
| Repository | Consultas a la base | Decidir nada |
| Entity | Representar tablas | Salir hacia el frontend: para eso están los DTO |

**Convenciones**
- Nombres: palabra del negocio en español + terminación técnica en inglés
  (`EquipoService`, `EquipoServiceImpl`, `EquipoRepository`, `EquipoController`).
- Entidades con `@Getter @Setter @NoArgsConstructor`, sin `@Data`.
- El controlador recibe y devuelve DTO, nunca entidades.
- Las rutas son las que están comentadas en `api.js` (p. ej. `GET /equipos`).
- Cada `ServiceImpl` lleva sus pruebas. La lista de qué probar sale de `pruebas/api.test.js`.
- La contraseña de la base nunca va en el código: se usan `${DB_URL}`, `${DB_USERNAME}` y `${DB_PASSWORD}`.

### Forma de trabajar en cada sesión

1. Leer este plan para saber dónde vamos.
2. Una sola pieza por vez (por ejemplo, la entidad `Equipo`).
3. Miller la escribe y la corre; Claude la revisa.
4. Cuando funciona: Miller hace el commit y se marca el paso aquí.
   Commits pequeños: uno por cada entidad (y luego por cada repositorio, servicio o controlador).

Orden de construcción (acordado el 17 dic 2026):
- **Fase A: todas las entidades primero**, en el orden del plan (dependen unas de otras y así
  la base queda completa y coherente). Un commit por entidad.
- **Fase B: tema por tema**, cada uno de punta a punta: repositorio → servicio → controlador →
  probar la ruta. Un commit por cada paso. Así cada tema se puede probar apenas se termina
  y el patrón se aprende en Equipo y se repite en los demás.
Las reglas de cada servicio salen de `frontend/js/api.js` y `frontend/pruebas/api.test.js`;
las rutas de los controladores, de los comentarios de `api.js`.

### Pasos

- [x] Diseño de tablas (aprobado el 17 dic 2026). 13 tablas: equipo, horario_equipo, zona,
      puesto, actividad_puesto, colaborador (con `es_apoyo` y `horas_semanales`),
      restriccion_puesto, usuario (separado de colaborador: quien entra a la app),
      asignacion (única por colaborador + fecha), publicacion, publicacion_asignacion (copia,
      sin llaves foráneas obligatorias), solicitud (`antes` en jsonb) y prestamo
- [x] Fase A, entidades JPA en este orden: equipo → zona → puesto → colaborador →
      usuario → asignación → el resto (13 tablas creadas el 17 dic 2026, + 8 enums)
      Ojo: los enums crean un `check` en la tabla; `ddl-auto: update` NO lo actualiza si se
      agrega un valor nuevo al enum. Habrá que cambiarlo a mano (o pasar a Flyway más adelante).
- [ ] Fase B, por tema (repositorio → servicio → controlador → probar): equipo → zona → puesto →
      colaborador → asignación → publicación → portal → solicitud → préstamo.
      Reglas: las de `api.js` (las pruebas dicen cuáles son); rutas: las comentadas en `api.js`
- [ ] `guardarAsignaciones` como transacción (`@Transactional`)
- [ ] Autenticación real (paquete `security/`): agregar `spring-boot-starter-security` al `pom.xml`,
      contraseña cifrada (BCrypt), roles ADMIN / LIDER / COLABORADOR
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
- [x] `.claude/` agregado al `.gitignore` (falta sacarlo de git: `git rm -r --cached frontend/.claude`)
- [ ] README con cómo correr todo (cuando exista el backend)

## Fase 5: auditoría final antes de entregar

- [ ] Errores: revisar cada regla de `api.test.js` contra el backend (que el servidor las cumpla todas)
- [ ] Código duplicado: lógica repetida entre servicios o entre frontend y backend
- [ ] Código muerto: funciones, clases o archivos que ya no se usan (p. ej. el modo demo si ya no hace falta)
- [ ] Seguridad: que cada ruta pida el rol correcto, que ninguna respuesta lleve `contrasenaHash`,
      que no haya contraseñas ni datos reales en git
- [ ] Pruebas: que todas pasen (frontend y backend) y que cada servicio tenga las suyas
- [ ] Orden: nombres consistentes, comentarios al día, `PLAN.md` y README actualizados
- [ ] Prueba completa a mano: admin, líder y colaborador, de principio a fin
