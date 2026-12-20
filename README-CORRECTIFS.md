# Correctifs ciblés MadBet 2.7.1

Fichiers modifiés uniquement :
- `app/index.html` : version affichée et cache-busting alignés sur 2.7.1 ; navigation principale ramenée à Jeux, Découvrir et Compte.
- `app/app.js` : erreurs API plus explicites avec URL et cause ; version de la page À propos alignée ; les deux tables Live indiquent précisément les éléments fournisseur manquants au lieu de simuler un lancement.
- `app/network-status.js` : indicateur de panne avec diagnostic réseau/API et URL.
- `app/styles.css` : espacement de la navigation et des options du Compte, prévention des chevauchements sur petits écrans.
- `manifest.json` : version alignée sur 2.7.1.

Les données, migrations SQL et autres fichiers du projet original ne sont pas modifiés.

## Limite technique importante

Le catalogue affiche 11 jeux : 9 jeux natifs reliés à leurs routes API et 2 tables Live Dealer. Ces 2 tables ne peuvent pas devenir réellement jouables sans URL/API et accès d'un fournisseur Live Dealer officiel. Le correctif affiche cette cause explicitement et n'invente pas de résultats. Les autres jeux dépendent de la disponibilité réelle des routes API et de Supabase configurés sur le serveur.
