import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import authRoutes from './routes/auth.js';
import aviatorRoutes from './routes/aviator.js';
import jetxRoutes from './routes/jetx.js';

const app = express();
app.use(helmet());
const configuredOrigins = (process.env.FRONTEND_ORIGIN || 'http://localhost:5500').split(',').map(v => v.trim()).filter(Boolean);
// Production Cloudflare domain plus any explicitly configured preview/local origins.
const allowedOrigins = new Set([...configuredOrigins, 'https://mg.madbet.workers.dev']);
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(new Error(`Origine CORS non autorisée: ${origin}`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json({ limit:'20kb' }));
app.use('/api', rateLimit({ windowMs:15*60*1000, limit:5000, standardHeaders:true, legacyHeaders:false }));
app.get('/api/health', (_req,res) => res.json({ status:'ok', app:'MadBet API' }));
app.use('/api/auth', authRoutes);
app.use('/api/aviator', aviatorRoutes);
app.use('/api/jetx', jetxRoutes);
app.use((req,res) => res.status(404).json({ error:`Route API introuvable: ${req.method} ${req.path}` }));
app.use((err,_req,res,_next) => { console.error(err); res.status(500).json({ error:'Erreur serveur MadBet.' }); });
const port = Number(process.env.PORT || 4000);
app.listen(port, () => console.log(`MadBet API listening on :${port}`));
