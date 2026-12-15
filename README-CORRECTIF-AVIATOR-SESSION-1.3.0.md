# KLSBET — Correctif Aviator GM et conservation de session (1.3.0)

## Fichiers modifiés
- `index.html` : deux panneaux de mise démo inspirés de la vidéo, boutons de mise/encaissement et mention claire des crédits virtuels.
- `app.js` : animation du flux Aviator, mises et encaissements en crédits démo locaux, conservation de la page/position, session non supprimée lors d'une erreur réseau ou HTTP 404.
- `styles.css` : mise en forme mobile des panneaux Aviator.
- `package.json` : version 1.3.0.

## Installation
Remplacer les fichiers portant les mêmes noms dans le projet KLSBET, puis redéployer le frontend et le backend selon l'hébergement utilisé. Ne pas remplacer `.env` ni publier de clés secrètes.

## Fonctionnement et limites
- Si `/api/aviator/live` répond, l'interface utilise le flux de tours du backend.
- Si l'API est momentanément inaccessible, l'écran continue avec une simulation locale explicitement marquée « DÉMO LOCALE ».
- Les deux panneaux « Miser » et « Encaisser » utilisent uniquement des crédits virtuels enregistrés dans le navigateur (`localStorage`). Ils ne sont ni des dépôts, ni des retraits, ni de l'argent réel. Le solde local n'est pas sécurisé et ne doit jamais être utilisé comme portefeuille réel.
- Cette interface n'est pas le jeu officiel SPRIBE Aviator et ne se connecte pas à ses serveurs.
- La session utilisateur n'est supprimée automatiquement que si le backend renvoie 401 ou 403. Une erreur réseau, 404 ou 5xx ne supprime plus le jeton local. La dernière page visitée et sa position de défilement sont restaurées après rechargement.

## Vérifications effectuées
- `node --check app.js` : réussi.
- Analyse HTML : réussie, sans identifiants HTML dupliqués.

La connexion réelle, les résultats synchronisés entre appareils et toute fonction d'argent réel nécessitent un backend opérationnel et une intégration autorisée séparée.
