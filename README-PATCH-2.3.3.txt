KLSBET 2.3.3 — PATCH ACTIVITÉ VIRTUELLE
========================================

Fichiers fournis (uniquement les fichiers ajoutés/modifiés) :
- app.js
- index.html
- styles.css
- src/routes/aviator.js

Fonctionnement :
- Le panneau « Joueurs virtuels » affiche 10 lignes d'exemple avec identifiants masqués (3 chiffres + *** + 4 chiffres).
- Le compteur de profils virtuels varie entre 2 000 et 5 000 et se rafraîchit toutes les 12 secondes.
- Les mises et gains de cette zone sont des valeurs fictives de démonstration, explicitement séparées des mises réelles.
- La section « Toutes les mises » existante reste réservée aux paris réellement enregistrés dans Supabase.
- Aucun solde de compte réel n'est modifié par cette simulation.

Installation :
1. Décompresser l'archive à la racine du projet.
2. Remplacer app.js, index.html et styles.css.
3. Ajouter/remplacer src/routes/aviator.js.
4. Redéployer le backend Node/Express et le frontend.
5. Vérifier que le serveur expose bien /api/aviator/virtual-activity.

Aucune migration SQL n'est nécessaire pour ce panneau.
Version d'interface : 2.3.3
