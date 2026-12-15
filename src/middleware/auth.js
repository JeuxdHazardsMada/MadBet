import { supabaseForUser } from "../supabase.js";

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Connexion requise." });
  try {
    const client = supabaseForUser(token);
    const { data, error } = await client.auth.getUser(token);
    if (error || !data?.user) return res.status(401).json({ error: "Session invalide ou expirée." });
    req.user = data.user;
    req.supabase = client;
    next();
  } catch {
    return res.status(401).json({ error: "Impossible de vérifier la session." });
  }
}
