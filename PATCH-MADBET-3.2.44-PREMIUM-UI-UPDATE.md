# MadBet 3.2.44 — correctif Premium Jeux / Découvrir et mises à jour

## Modifications
- Synchronisation des versions de départ à `3.2.44` dans `package.json`, les deux manifestes et les deux fichiers `app-version.json`.
- Le script `scripts/bump-version.js` incrémente la version patch au prochain déploiement et synchronise les numéros visibles dans les pages, les fichiers JS, les manifestes et les métadonnées.
- Le workflow GitHub ajoute désormais tous les fichiers versionnés modifiés par le script automatique.
- La notification de publication de version est maintenant une fenêtre modale centrée, avec voile assombri, présentation premium, version mise en évidence et boutons distincts.
- Accepter mémorise la version acceptée sur l'appareil puis recharge l'application. Cette même version ne sera plus proposée.
- Refuser ferme seulement la fenêtre pour la session courante; la notification est proposée à nouveau au prochain rechargement ou à la prochaine reconnexion.
- La version installée est comparée à la version intégrée dans la page chargée, et non à la version distante récupérée ensuite.
- Refonte visuelle premium des espaces Découvrir et Jeux, sans supprimer le catalogue, les liens ni les fonctionnalités existantes.

## Publication
1. Déployer les fichiers du projet.
2. Une fois la nouvelle version réellement déployée, ouvrir Administration → Versions.
3. Publier la version déjà déployée (par exemple `3.2.45` après le prochain incrément automatique) et renseigner les notes.
4. Les utilisateurs dont l'application est plus ancienne verront la fenêtre de mise à jour.

Aucune migration SQL ni suppression de données n'est requise pour ce correctif.
