import express from 'express';
import { fileURLToPath } from 'node:url';

const router = express.Router();
// Autorise seulement vos applications à afficher le jeu en iframe.
const parents = (process.env.FRONTEND_ORIGIN || 'http://localhost:5500').split(',').map(v => v.trim()).join(' ');
router.use((_req, res, next) => {
  res.removeHeader('X-Frame-Options');
  res.set('Content-Security-Policy', `default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self' ${parents}`);
  next();
});
router.use(express.static(fileURLToPath(new URL('../../game-ui', import.meta.url))));
export default router;
