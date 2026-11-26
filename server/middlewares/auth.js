import jwt from 'jsonwebtoken';
import { UnauthorizedError, ForbiddenError, NotFoundError } from '../utils/index.js';
import config from '../config/index.js';
import User from '../models/User.js';
import { USER_ROLES } from '../constants/index.js';

export const protect = async (req, res, next) => {
  let token;

  if (req.cookies?.accessToken) {
    token = req.cookies.accessToken;
  } else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return next(new UnauthorizedError('Not authorized to access this route'));
  }

  try {
    const decoded = jwt.verify(token, config.jwt.secret);
    // Always load the freshest user document so role changes and kicks take
    // effect immediately (never trust stale role/status claims in the JWT).
    const user = await User.findById(decoded.id);
    if (!user) {
      return next(new NotFoundError('User not found'));
    }
    req.user = user;
    if (!req.user.company) {
      req.user.company = null;
    }
    next();
  } catch (err) {
    next(new UnauthorizedError('Not authorized to access this route'));
  }
};

/**
 * Requires the authenticated user to be an approved member of a company.
 * Must run after `protect`. Responds 403 with the current approval code so the
 * client can render the correct pending / rejected / kicked state.
 */
export const requireApproved = (req, res, next) => {
  if (!req.user) {
    return next(new UnauthorizedError('Not authorized to access this route'));
  }

  if (req.user.approvalStatus !== 'APPROVED' || !req.user.company) {
    return res.status(403).json({
      success: false,
      code: req.user.approvalStatus,
      message: req.user.statusMessage || 'Account is not approved for company access.',
    });
  }

  return next();
};

/**
 * Requires the authenticated user to hold one of the allowed roles.
 * Must run after `requireApproved` (and `protect`).
 */
export const requireRoles =
  (...allowedRoles) =>
  (req, res, next) => {
    if (!req.user) {
      return next(new UnauthorizedError('Not authorized to access this route'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Your role (${req.user.role}) is not permitted to perform this action.`,
      });
    }

    return next();
  };

export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      throw new UnauthorizedError('Not authorized to access this route');
    }
    if (!roles.includes(req.user.role)) {
      throw new ForbiddenError(`User role ${req.user.role} is not authorized to access this route`);
    }
    next();
  };
};

export const isAdmin = authorize(USER_ROLES.ADMIN);
export const isManagerOrAdmin = authorize(USER_ROLES.MANAGER, USER_ROLES.ADMIN);

export default protect;
