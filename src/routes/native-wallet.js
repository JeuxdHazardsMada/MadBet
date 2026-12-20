import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

function noCache(res) {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.set('Pragma', 'no-cache');
}

// Read-only wallet endpoints. All reads use the caller's Supabase JWT and RLS.
router.get('/', async (req, res) => {
  noCache(res);
  const { data: wallet, error: walletError } = await req.supabase
    .from('cash_wallets')
    .select('balance,updated_at')
    .eq('user_id', req.user.id)
    .maybeSingle();

  if (walletError) return res.status(503).json({ error: 'Impossible de lire le portefeuille MGA.' });
  if (!wallet) return res.status(404).json({ error: 'Portefeuille MGA introuvable.' });

  const { data: transactions, error: txError } = await req.supabase
    .from('cash_transactions')
    .select('id,reference,kind,method,amount,status,created_at,updated_at')
    .eq('user_id', req.user.id)
    .order('created_at', { ascending: false })
    .limit(20);

  if (txError) return res.status(503).json({ error: 'Impossible de lire les transactions du portefeuille.' });
  return res.json({
    currency: 'MGA',
    balance: Number(wallet.balance),
    updatedAt: wallet.updated_at,
    transactions: (transactions || []).map((item) => ({
      id: item.id,
      reference: item.reference,
      kind: item.kind,
      method: item.method,
      amount: Number(item.amount),
      status: item.status,
      createdAt: item.created_at,
      updatedAt: item.updated_at
    }))
  });
});

router.get('/transactions', async (req, res) => {
  noCache(res);
  const parsed = Number.parseInt(req.query.limit, 10);
  const limit = Number.isFinite(parsed) ? Math.max(1, Math.min(parsed, 100)) : 30;
  const { data, error } = await req.supabase
    .from('cash_transactions')
    .select('id,reference,kind,method,amount,status,created_at,updated_at')
    .eq('user_id', req.user.id)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) return res.status(503).json({ error: 'Impossible de lire les transactions du portefeuille.' });
  return res.json({ transactions: (data || []).map((item) => ({
    id: item.id,
    reference: item.reference,
    kind: item.kind,
    method: item.method,
    amount: Number(item.amount),
    status: item.status,
    createdAt: item.created_at,
    updatedAt: item.updated_at
  })) });
});

export default router;
