MADBET 3.2.34 — CORRECTIF FINAL CLOUDFLARE SPA

CAUSE CONFIRMEE PAR LE BUILD LOG:
Cloudflare lit encore un fichier _redirects contenant des règles de fallback vers /index.html. Les règles aux lignes 5, 8 et 10 provoquent l'erreur 100324.

A INSTALLER A LA RACINE DU REPOSITORY (même niveau que index.html):
1. Remplacer wrangler.jsonc par celui du ZIP.
2. Remplacer le fichier _redirects existant par le fichier _redirects VIDE fourni ici. Ne pas ajouter de règles de redirection dans ce fichier.
3. Ajouter/remplacer .assetsignore pour exclure .git, .wrangler et node_modules de l'upload des assets.
4. Vérifier dans GitHub que _redirects est bien vide (0 octet) et que wrangler.jsonc est à la racine.
5. Commit + push, puis relancer le déploiement.

IMPORTANT:
Le build log précédent prouve que l'ancien _redirects est toujours présent dans le dépôt déployé. Ajouter seulement wrangler.jsonc ne le supprime pas. Le fichier vide doit remplacer celui-ci dans le même dossier de sortie configuré par Cloudflare.

Le SPA fallback est assuré par assets.not_found_handling = "single-page-application" dans wrangler.jsonc.
Ce correctif n'affirme pas que le déploiement live a réussi; un nouveau build log est nécessaire pour le confirmer.
