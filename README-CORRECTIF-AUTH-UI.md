KLSBET — Correctif interface Auth
================================

Fichiers modifiés uniquement :
- index.html
- app.js
- styles.css

Modifications :
1. La confirmation « Je confirme avoir 18 ans ou plus » est maintenant une vraie case à cocher visible uniquement pendant l'inscription.
2. La case doit être cochée avant l'envoi du formulaire. Le contrôle côté JavaScript est conservé.
3. Le lien « Déjà inscrit ? Connexion » est remplacé par un bouton premium vert émeraude, placé sous « Créer mon compte ».
4. Le lien bascule directement vers le formulaire de connexion.
5. Le formulaire conserve ses champs et son fonctionnement Supabase existants.

Déploiement :
- Remplacer les trois fichiers dans le projet par ceux de cette archive.
- Redéployer le site Cloudflare Workers/Pages selon le déploiement actuel.
- Vider le cache du navigateur ou ouvrir le site dans un onglet privé pour vérifier la nouvelle interface.

Note :
Ce correctif modifie l'interface et le contrôle local de la case d'âge. Il ne change pas la configuration Supabase ni les règles de vérification d'âge côté serveur.
