// authMiddleware.js

const jwt = require("jsonwebtoken");
const { PrismaClient } = require("@prisma/client");
const { tienePermiso, puedeAccederATitulo } = require("../utils/permissions");

const prisma = new PrismaClient();

// -------------------------------------------------------
// Un título DEMO con fechaVencimiento cumplida bloquea a sus
// usuarios. Vigente hasta el día de vencimiento inclusive
// (comparación de fechas en hora Colombia, UTC-5).
// Títulos reales (esDemo=false) o demos sin fecha no expiran.
// -------------------------------------------------------
const demoVencido = (titulo) => {
  if (!titulo || !titulo.esDemo || !titulo.fechaVencimiento) return false;
  const hoyColombia = new Date(Date.now() - 5 * 3600000)
    .toISOString()
    .split("T")[0];
  const vence = new Date(titulo.fechaVencimiento).toISOString().split("T")[0];
  return hoyColombia > vence;
};

const MENSAJE_DEMO_VENCIDO =
  "El período de demostración ha finalizado. Contacta al administrador para activar tu cuenta.";

// -------------------------------------------------------
// Un título minero con estado distinto de ACTIVO (INACTIVO o
// SUSPENDIDO, seteado desde el modal "Editar Título") bloquea
// a todos sus usuarios locales — login y cualquier request
// posterior con un token ya emitido.
// -------------------------------------------------------
const tituloBloqueado = (titulo) => {
  if (!titulo) return false;
  return titulo.estado !== "ACTIVO";
};

const MENSAJE_TITULO_BLOQUEADO =
  "Título minero inactivo. Contáctese con el administrador.";

const authMiddleware = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Token no proporcionado",
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (error) {
      if (error.name === "TokenExpiredError") {
        return res.status(401).json({
          success: false,
          message: "La sesión ha expirado. Por favor inicia sesión nuevamente.",
          expired: true,
        });
      }
      return res.status(401).json({
        success: false,
        message: "Token inválido",
        expired: false,
      });
    }

    const usuario = await prisma.usuario.findUnique({
      where: { id: decoded.id },
      include: {
        tituloMinero: {
          select: { estado: true, esDemo: true, fechaVencimiento: true },
        },
      },
    });

    if (!usuario) {
      return res.status(401).json({
        success: false,
        message: "Usuario no encontrado",
      });
    }

    if (!usuario.activo) {
      return res.status(403).json({
        success: false,
        message: "Usuario desactivado",
      });
    }

    // Los roles globales (ADMIN, ASESOR) no tienen tituloMineroId,
    // así que nunca quedan bloqueados por un título desactivado o
    // un demo vencido.
    if (tituloBloqueado(usuario.tituloMinero)) {
      return res.status(403).json({
        success: false,
        message: MENSAJE_TITULO_BLOQUEADO,
        tituloBloqueado: true,
      });
    }

    if (demoVencido(usuario.tituloMinero)) {
      return res.status(403).json({
        success: false,
        message: MENSAJE_DEMO_VENCIDO,
        demoExpirado: true,
      });
    }

    const { tituloMinero, ...usuarioPlano } = usuario;
    req.user = usuarioPlano;
    next();
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Error interno del servidor",
    });
  }
};

const roleMiddleware = (rolesPermitidos) => {
  return (req, res, next) => {
    if (!rolesPermitidos.includes(req.user.rol)) {
      return res.status(403).json({
        success: false,
        message: "No autorizado",
      });
    }
    next();
  };
};

// -------------------------------------------------------
// En lugar de pasar una lista de roles, se pasa el nombre
// semántico de la acción definida en permissions.js.
//
// Uso en rutas:
//   router.post('/fri', authMiddleware, permisoMiddleware('CREAR_FRI'), handler)
//
// Ventaja: si en el futuro cambia qué roles pueden crear FRIs,
// solo se edita permissions.js, no cada ruta.
// -------------------------------------------------------
const permisoMiddleware = (accion) => {
  return (req, res, next) => {
    if (!tienePermiso(req.user, accion)) {
      return res.status(403).json({
        success: false,
        message: `No tienes permiso para realizar esta acción: ${accion}`,
      });
    }
    next();
  };
};

// -------------------------------------------------------
// Verifica que el usuario pueda acceder al título minero
// indicado en req.params.tituloId o req.body.tituloMineroId.
//
// Uso en rutas:
//   router.get('/titulos/:tituloId/fris', authMiddleware, tituloMiddleware, handler)
//
// Roles globales (ADMIN, ASESOR) siempre pasan.
// Roles locales solo pasan si el tituloId coincide con el suyo.
// -------------------------------------------------------
const tituloMiddleware = (req, res, next) => {
  // El ID del título puede venir como parámetro de ruta o en el body
  const tituloId = req.params.tituloId || req.body.tituloMineroId;

  // Si no hay ID de título en la petición, dejamos pasar
  // (la validación de existencia la hace el handler)
  if (!tituloId) {
    return next();
  }

  if (!puedeAccederATitulo(req.user, tituloId)) {
    return res.status(403).json({
      success: false,
      message: "No tienes acceso a este título minero",
    });
  }

  next();
};

module.exports = {
  authMiddleware,
  roleMiddleware,
  permisoMiddleware, // nuevo — reemplaza a roleMiddleware en rutas nuevas
  tituloMiddleware, // nuevo — filtra acceso por título minero
  demoVencido, // demo con fechaVencimiento cumplida
  MENSAJE_DEMO_VENCIDO,
  tituloBloqueado, // título con estado distinto de ACTIVO
  MENSAJE_TITULO_BLOQUEADO,
};
