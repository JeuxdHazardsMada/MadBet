import { createClient } from '@supabase/supabase-js';

const GAME_CODES = new Set([
  'roulette', 'blackjack', 'baccarat', 'plinko', 'dice',
  'slots_777', 'slots_fruit', 'slots_gems', 'lucky_wheel',
  'live_roulette', 'live_baccarat'
]);

function validateOperation({ gameCode, reference, amount }) {
  if (!GAME_CODES.has(gameCode)) throw new Error('Code de jeu MadBet invalide.');
  if (typeof reference !== 'string' || !/^[A-Za-z0-9:_-]{8,120}$/.test(reference)) {
    throw new Error('Référence idempotente invalide.');
  }
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 1_000_000_000) {
    throw new Error('Montant MGA invalide.');
  }
}

// Called by a game handler with the authenticated, user-scoped Supabase client.
// The SQL function checks auth.uid(), locks the wallet and prevents duplicate debits.
export async function debitStake(userSupabase, { gameCode, reference, amount }) {
  validateOperation({ gameCode, reference, amount });
  if (!userSupabase) throw new Error('Client Supabase utilisateur requis.');
  const { data, error } = await userSupabase.rpc('madbet_native_wallet_debit', {
    p_game_code: gameCode,
    p_reference: reference,
    p_amount: amount
  });
  if (error) throw new Error(error.message || 'Débit du portefeuille impossible.');
  return data;
}

// Payouts are server-only. Never expose the service-role key to the browser.
let adminClient;
function getAdminClient() {
  if (adminClient) return adminClient;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('SUPABASE_SERVICE_ROLE_KEY manquant côté serveur.');
  adminClient = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
  return adminClient;
}

export async function creditPayout({ userId, gameCode, reference, amount }) {
  validateOperation({ gameCode, reference, amount });
  if (typeof userId !== 'string' || !/^[0-9a-f-]{36}$/i.test(userId)) {
    throw new Error('Identifiant utilisateur invalide.');
  }
  const { data, error } = await getAdminClient().rpc('madbet_native_wallet_credit', {
    p_user_id: userId,
    p_game_code: gameCode,
    p_reference: reference,
    p_amount: amount
  });
  if (error) throw new Error(error.message || 'Crédit du portefeuille impossible.');
  return data;
}
