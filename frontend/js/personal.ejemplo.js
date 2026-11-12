/**
 * ARCHIVO DE EJEMPLO - nombres inventados.
 * Para usar la app: copia este archivo como "personal.js"
 * y reemplaza los nombres por el personal real.
 * personal.js está en .gitignore y NUNCA se sube al repositorio.
 *
 * En modo demo este personal es el del área de "Limpieza" (equipo 1, ver demo.js).
 *
 * Restricciones (opcionales), con los id de los puestos de Limpieza (PUESTOS_LIMPIEZA en demo.js):
 *   puestosPermitidos:   [26]      -> SOLO puede estar en esos puestos (p. ej. el líder)
 *   puestosNoPermitidos: [24, 28]  -> puede estar en cualquiera MENOS esos
 * Escribe solo los puestos, nunca el motivo (si es médico, es dato sensible).
 */
const PERSONAL = [
  { id: 1, nombre: "Ana Pérez Gómez" },
  { id: 2, nombre: "Carlos Ruiz Mejía", puestosNoPermitidos: [24, 28] },
  { id: 3, nombre: "Laura Gómez Ríos", puestosPermitidos: [26] },
];
