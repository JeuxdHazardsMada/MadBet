import { Router } from "express";
const router = Router();

router.get("/wallet", async (req, res) => {
  const { data, error } = await req.supabase.from("demo_wallets")
    .select("balance").eq("user_id", req.user.id).maybeSingle();
  if (error) return res.status(500).json({ error: error.message });
  res.json({ currency: "DEMO_CREDIT", balance: data?.balance ?? 0 });
});

router.get("/bets", async (req, res) => {
  const { data, error } = await req.supabase.from("demo_bets")
    .select("id, stake, crash_at, cashout_at, payout, status, created_at")
    .eq("user_id", req.user.id).order("created_at", { ascending: false }).limit(50);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ bets: data ?? [] });
});

router.post("/round", async (req, res) => {
  const stake = Number(req.body?.stake);
  const cashoutAt = req.body?.cashoutAt == null ? null : Number(req.body.cashoutAt);
  if (!Number.isSafeInteger(stake) || stake < 400 || stake > 500000)
    return res.status(400).json({ error: "Mise démo : 400 à 500 000 MGA." });
  if (cashoutAt !== null && (!Number.isFinite(cashoutAt) || cashoutAt < 1 || cashoutAt > 1000))
    return res.status(400).json({ error: "Valeur cashout invalide." });

  // RPC atomique côté PostgreSQL : évite les doubles dépenses/concurrences.
  const { data, error } = await req.supabase.rpc("klsbet_play_demo_round", {
    p_stake: stake, p_cashout_at: cashoutAt
  });
  if (error) return res.status(400).json({ error: error.message });
  res.status(201).json({
    mode: "DEMO",
    warning: "Crédits virtuels uniquement, sans valeur monétaire.",
    bet: data.bet,
    balance: data.balance
  });
});
export default router;
