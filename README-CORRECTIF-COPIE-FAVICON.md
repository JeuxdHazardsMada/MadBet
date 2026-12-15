KLSBET — Correctif 1.2.1

Fichiers à remplacer/ajouter :
- index.html : restauration du favicon avec URL absolues et cache-busting.
- favicon.ico : icône à la racine du site.
- assets/favicon.png, assets/icon-192.png, assets/klsbet-logo.png : ressources d’icône/logo.
- app.js et styles.css : limitation de la sélection/copie du contenu visible.

Déploiement : fusionner ces fichiers avec le projet KLSBET 1.2.0, puis redéployer le site.
Après déploiement, fermer les anciens onglets et vider le cache du navigateur si l’ancienne icône reste affichée.

Limite technique : la protection contre la copie est une mesure côté navigateur. Elle bloque les gestes ordinaires de sélection, menu contextuel, copier/couper et glisser-déposer. Elle ne peut pas empêcher les captures d’écran, la photographie de l’écran ou l’inspection du code par un utilisateur techniquement avancé. Les champs de formulaire restent sélectionnables pour permettre la saisie.
