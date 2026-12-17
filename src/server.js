import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { createClient } from '@supabase/supabase-js';
import authRoutes from './routes/auth.js';
import aviatorRoutes from './routes/aviator.js';
import jetxRoutes from './routes/jetx.js';

const app = express();
app.use(helmet());
const origins = (process.env.FRONTEND_ORIGIN || 'http://localhost:5500').split(',').map(v => v.trim());
app.use(cors({ origin: origins, credentials:true }));
app.use(express.json({ limit:'20kb' }));
app.use('/api', rateLimit({ windowMs:15*60*1000, limit:5000, standardHeaders:true, legacyHeaders:false }));
app.get('/api/health', (_req,res) => res.json({ status:'ok', app:'MadBet API', gameScheduler: gameSchedulerEnabled, gameSchedulerStatus: !gameSchedulerEnabled ? 'disabled' : (Object.values(schedulerGames).every(x => x.lastSuccessAt) && !Object.values(schedulerGames).some(x => x.lastError) ? 'ok' : 'degraded'), games: schedulerGames, schedulerLastSuccessAt, schedulerLastError }));
app.use('/api/auth', authRoutes);
app.use('/api/aviator', aviatorRoutes);
app.use('/api/jetx', jetxRoutes);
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
const schedulerGames = { aviator: { lastSuccessAt:null, lastError:null, consecutiveFailures:0 }, jetx: { lastSuccessAt:null, lastError:null, consecutiveFailures:0 }, splix: { lastSuccessAt:null, lastError:null, consecutiveFailures:0 }, oriz: { lastSuccessAt:null, lastError:null, consecutiveFailures:0 }, protex: { lastSuccessAt:null, lastError:null, consecutiveFailures:0 }, skyme: { lastSuccessAt:null, lastError:null, consecutiveFailures:0 } };
if (gameSchedulerEnabled) {
  const adminSupabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
  const advanceSharedRounds = async () => {
    if (schedulerBusy) return;
    schedulerBusy = true;
    try {
      // The SQL RPC is idempotent and serializes round creation with an advisory lock.
      let tickFailed = false;
      const schedulerTasks = [
        ['aviator', () => adminSupabase.rpc('klsbet_aviator_state')],
        ['jetx', () => adminSupabase.rpc('klsbet_jetx_live')],
        ...['splix', 'oriz', 'protex', 'skyme'].map(game => [game, () => adminSupabase.rpc('madbet_v34_scheduler_tick')])
      ];
      // Le tick partagé des quatre jeux est appelé une seule fois par seconde.
      // Les verrous advisory SQL rendent l'appel idempotent en cas de redémarrage ou de concurrence.
      const completed = new Set();
      for (const [game, run] of schedulerTasks) {
        if (['splix','oriz','protex','skyme'].includes(game) && completed.has('shared-crash')) {
          const stamp = new Date().toISOString();
          schedulerGames[game].lastSuccessAt = stamp;
          schedulerGames[game].lastError = null;
          schedulerGames[game].consecutiveFailures = 0;
          continue;
        }
        const { error } = await run();
        if (['splix','oriz','protex','skyme'].includes(game)) completed.add('shared-crash');
        if (error) {
          tickFailed = true;
          const affected = ['splix','oriz','protex','skyme'].includes(game) ? ['splix','oriz','protex','skyme'] : [game];
          for (const name of affected) {
            schedulerGames[name].lastError = error.message;
            schedulerGames[name].consecutiveFailures += 1;
          }
          schedulerLastError = `${game}: ${error.message}`;
          const lastLogged = schedulerLastErrorAt.get(game) || 0;
          if (Date.now() - lastLogged >= 30000) {
            console.error(`[game-scheduler] ${game}: ${error.message}`);
            schedulerLastErrorAt.set(game, Date.now());
          }
        } else {
          const affected = ['splix','oriz','protex','skyme'].includes(game) ? ['splix','oriz','protex','skyme'] : [game];
          schedulerLastErrorAt.delete(game);
          for (const name of affected) {
            schedulerGames[name].lastSuccessAt = new Date().toISOString();
            schedulerGames[name].lastError = null;
            schedulerGames[name].consecutiveFailures = 0;
          }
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
  console.log('[game-scheduler] AviaD + JetAv + SpliX + OriZ + ProteX + SkyMe continuous rounds enabled');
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
