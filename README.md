# TNS Révision — Imagine Experts

Application web statique (HTML/JS, aucun build) pour simuler les cotisations sociales des
travailleurs non salariés (TNS) et automatiser la révision comptable annuelle.

## Fonctionnalités

- **Simulateur de cotisations TNS** basé sur les barèmes officiels URSSAF (moteur de calcul
  publicodes / mon-entreprise), régimes commerçant/artisan et libéral.
- **Analyse d'échéanciers URSSAF en PDF** par extraction de texte (pdf.js, sans OCR ni IA) :
  classement par nature et par année de rattachement (N, N-1).
- **Rapprochement comptabilité Tiime** (saisie manuelle des provisions 486 et règlements
  437/512 en v1) avec l'échéancier URSSAF.
- **Écritures de régularisation de clôture** générées automatiquement (comptes 646/486/437/512),
  exportables en CSV.
- **Prévision N+1** : cotisations estimées et échéancier de trésorerie trimestriel.
- **Rapports** : rapport de révision comptable (expert) et synthèse client, imprimables en PDF.

## Utilisation

Ouvrir `index.html` dans un navigateur moderne, ou servir le dossier en statique :

```bash
python3 -m http.server 8080
# puis http://localhost:8080
```

Toutes les données restent dans le navigateur (localStorage) : aucune donnée n'est envoyée
à un serveur. Le parsing PDF nécessite un accès internet au chargement de pdf.js (CDN).

## Limites

- Application 100 % statique : pas d'authentification serveur ni de base partagée.
- Les PDF scannés (images) ne sont pas lisibles (pas d'OCR, volontairement).
- Les barèmes sont embarqués et doivent être vérifiés/mis à jour chaque année.
