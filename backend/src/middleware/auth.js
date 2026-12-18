import jwt from 'jsonwebtoken';
import db from '../database/dbStore.js';
import { getJwtSecret } from '../config/jwt.js';

export const requireAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return res.status(401).json({ success: false, error: 'Unauthorized: Access token missing' });
  }

  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : authHeader;

  try {
    const decoded = jwt.verify(token, getJwtSecret());
    const user = db.findUserById(decoded.id);
    if (!user || user.status !== 'active') {
      return res.status(401).json({ success: false, error: 'Unauthorized: User not found or deactivated' });
    }
    if ((decoded.tv ?? 0) !== (user.token_version ?? 0)) {
      return res.status(401).json({ success: false, error: 'Unauthorized: Session revoked, please log in again' });
    }
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, error: 'Unauthorized: Invalid or expired token' });
  }
};

export const requireRole = (allowedRoles = []) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Authentication required' });
    }
    if (allowedRoles.length > 0 && !allowedRoles.includes(req.user.role) && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        error: `Access Denied: Requires one of [${allowedRoles.join(', ')}] permissions`,
      });
    }
    next();
  };
};

export default { requireAuth, requireRole };
