// backend/src/routes/androidRoutes.js
// Rutas para la aplicación Android de registro de producción

const express = require('express');
const router = express.Router();
const androidController = require('../controllers/androidController');
const { authMiddleware, permisoMiddleware } = require('../middleware/authMiddleware');

router.use(authMiddleware);

const puedeVerEstadisticas = permisoMiddleware('VER_ESTADISTICAS_OPERATIVAS');
const puedeRegistrar = permisoMiddleware('CREAR_FORMULARIO_OPERATIVO');

// ============================================
// RUTAS PARA PUNTOS DE REFERENCIA
// ============================================

// GET /api/android/puntos/:tituloMineroId
// Obtener puntos de referencia por título minero
router.get('/puntos/:tituloMineroId', puedeVerEstadisticas, androidController.getPuntosReferencia);

// ============================================
// RUTAS PARA REGISTRO DE PRODUCCIÓN
// ============================================

// POST /api/android/iniciar-registro
// Iniciar sesión de registro de producción
router.post('/iniciar-registro', puedeRegistrar, androidController.iniciarSesionRegistro);

// POST /api/android/registrar-ciclo
// Registrar un ciclo completado
router.post('/registrar-ciclo', puedeRegistrar, androidController.registrarCiclo);

// POST /api/android/registrar-ciclos-batch
// Registrar múltiples ciclos (sincronización offline)
router.post('/registrar-ciclos-batch', puedeRegistrar, androidController.registrarCiclosBatch);

// ============================================
// RUTAS PARA CONSULTAS Y ESTADÍSTICAS
// ============================================

// GET /api/android/ciclos-del-dia/:usuarioId/:tituloMineroId
// Obtener ciclos del día actual
router.get('/ciclos-del-dia/:usuarioId/:tituloMineroId', puedeVerEstadisticas, androidController.getCiclosDelDia);

// GET /api/android/estadisticas/:usuarioId/:tituloMineroId
// Obtener estadísticas de producción
// Query params opcionales: ?fechaInicio=2025-01-01&fechaFin=2025-01-31
router.get('/estadisticas/:usuarioId/:tituloMineroId', puedeVerEstadisticas, androidController.getEstadisticasProduccion);

module.exports = router;