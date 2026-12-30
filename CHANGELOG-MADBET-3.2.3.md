# MadBet 3.2.3 — Compte sombre et téléphone de retrait verrouillé

- Passage de l’espace Compte/Profil et de ses sous-écrans à une interface sombre avec contrastes renforcés.
- Champ téléphone du compte verrouillé après son premier enregistrement réussi ; le bouton d’enregistrement disparaît.
- Migration SQL ajoutée pour empêcher aussi côté serveur toute modification ultérieure du numéro. Une répétition avec le même numéro reste idempotente.
- Le numéro de retrait continue d’être lu depuis `profiles.phone` côté serveur.

Installation : appliquer `supabase/migrations/20261230_madbet_phone_immutable.sql`, puis déployer les fichiers du patch sur Cloudflare.
