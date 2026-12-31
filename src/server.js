import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { createClient } from '@supabase/supabase-js';
import authRoutes from './routes/auth.js';
import aviatorRoutes from './routes/aviator.js';
import jetxRoutes from './routes/jetx.js';
import virtualRoutes from './routes/virtual.js';
import crashRoutes from './routes/crash.js';
import crashUi from './routes/crash-ui.js';
import walletRoutes from './routes/native-wallet.js';
// Native casino game APIs (authenticated routes)
import rouletteRoutes from './routes/roulette.js';
import blackjackRoutes from './routes/blackjack.js';
import baccaratRoutes from './routes/baccarat.js';
import instantRoutes from './routes/instant.js';
import slotsRoutes from './routes/slots.js';
import luckyWheelRoutes from './routes/lucky-wheel.js';
import sportRoutes from './routes/sport.js';
import basketballRoutes from './routes/basketball.js';

const app = express();
// Render terminates TLS and forwards the client IP in X-Forwarded-For.
// Trust exactly one proxy hop so express-rate-limit can identify clients safely.
app.set('trust proxy', 1);
app.use(helmet());
const origins = (process.env.FRONTEND_ORIGIN || 'http://localhost:5500').split(',').map(v => v.trim());
app.use(cors({ origin: origins, credentials:true }));
app.use(express.json({ limit:'20kb' }));
app.use('/api', rateLimit({ windowMs:15*60*1000, limit:5000, standardHeaders:true, legacyHeaders:false }));
app.get('/api/health', (_req,res) => res.json({ status:'ok', app:'MadBet API', gameScheduler: gameSchedulerEnabled, gameSchedulerStatus: !gameSchedulerEnabled ? 'disabled' : (Object.values(schedulerGames).every(x => x.lastSuccessAt) && !Object.values(schedulerGames).some(x => x.lastError) ? 'ok' : 'degraded'), games: schedulerGames, schedulerLastSuccessAt, schedulerLastError }));
app.use('/api/auth', authRoutes);
app.use('/api/aviator', aviatorRoutes);
app.use('/api/jetx', jetxRoutes);
app.use('/api/virtual', virtualRoutes);
app.use('/api/crash', crashRoutes);
app.use('/crash', crashUi);
app.use('/api/v1/wallet', walletRoutes);
// All 9 non-live games are exposed below /api/v1.
app.use('/api/v1/roulette', rouletteRoutes);
app.use('/api/v1/blackjack', blackjackRoutes);
app.use('/api/v1/baccarat', baccaratRoutes);
app.use('/api/v1/instant', instantRoutes); // Plinko + Dice
app.use('/api/v1/slots', slotsRoutes); // 777 + Fruit + Gems
app.use('/api/v1/lucky-wheel', luckyWheelRoutes);
app.use('/api/sport', rateLimit({ windowMs:60_000, limit:60, standardHeaders:true, legacyHeaders:false }));
app.use('/api/sport', sportRoutes);
app.use('/api/sport/basketball', rateLimit({ windowMs:60_000, limit:5, standardHeaders:true, legacyHeaders:false }));
app.use('/api/sport/basketball', basketballRoutes);
app.use((req,res) => res.status(404).json({ error:`Route API introuvable: ${req.method} ${req.path}` }));
app.use((err,_req,res,_next) => { console.error(err); res.status(500).json({ error:'Erreur serveur MadBet.' }); });
// Always-on round driver: it advances both shared crash games even when no player is connected.
// The service-role key stays on the backend and is never sent to the browser.
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
const supabaseUrl = process.env.SUPABASE_URL;
const gameSchedulerEnabled = Boolean(serviceRoleKey && supabaseUrl);
let schedulerBusy = false;
let schedulerTimer = null;
const schedulerLastErrorAt = new Map();
let schedulerLastSuccessAt = null;
let schedulerLastError = null;
const schedulerGames = { aviator: { lastSuccessAt:null, lastError:null, consecutiveFailures:0 }, jetx: { lastSuccessAt:null, lastError:null, consecutiveFailures:0 }, skyme: { lastSuccessAt:null, lastError:null, consecutiveFailures:0 }, oriz: { lastSuccessAt:null, lastError:null, consecutiveFailures:0 }, protex: { lastSuccessAt:null, lastError:null, consecutiveFailures:0 }, splix: { lastSuccessAt:null, lastError:null, consecutiveFailures:0 } };
if (gameSchedulerEnabled) {
  const adminSupabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
  const advanceSharedRounds = async () => {
    if (schedulerBusy) return;
    schedulerBusy = true;
    try {
      let tickFailed = false;
      for (const game of ['aviator', 'jetx', 'skyme', 'oriz', 'protex', 'splix']) {
        const rpc = game === 'aviator' ? 'klsbet_aviator_state' : game === 'jetx' ? 'klsbet_jetx_live' : 'madbet_v30_tick';
        const args = ['skyme','oriz','protex','splix'].includes(game) ? { p_game: game } : undefined;
        const { error } = await adminSupabase.rpc(rpc, args);
        if (error) {
          tickFailed = true;
          schedulerGames[game].lastError = error.message;
          schedulerGames[game].consecutiveFailures += 1;
          schedulerLastError = `${game}: ${error.message}`;
          const lastLogged = schedulerLastErrorAt.get(game) || 0;
          if (Date.now() - lastLogged >= 30000) {
            console.error(`[game-scheduler] ${game}: ${error.message}`);
            schedulerLastErrorAt.set(game, Date.now());
          }
        } else {
          schedulerLastErrorAt.delete(game);
          schedulerGames[game].lastSuccessAt = new Date().toISOString();
          schedulerGames[game].lastError = null;
          schedulerGames[game].consecutiveFailures = 0;
        }
      }
      if (!tickFailed) { schedulerLastSuccessAt = new Date().toISOString(); schedulerLastError = null; }
    } catch (error) {
      schedulerLastError = error?.message || String(error);
      console.error('[game-scheduler] tick failed:', error?.message || error);
    } finally {
      schedulerBusy = false;
    }
  };
  schedulerTimer = setInterval(advanceSharedRounds, 1000);
  schedulerTimer.unref?.();
  void advanceSharedRounds();
  console.log('[game-scheduler] AviaD + JetAv + SkyMe + OriZ + ProteX + SpliX continuous rounds enabled');
} else {
  console.warn('[game-scheduler] disabled: configure SUPABASE_SERVICE_ROLE_KEY on the backend');
}

const port = Number(process.env.PORT || 4000);
const server = app.listen(port, () => console.log(`MadBet API listening on :${port}`));
const shutdown = () => {
  if (schedulerTimer) clearInterval(schedulerTimer);
  server.close(() => process.exit(0));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
