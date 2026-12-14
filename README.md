# TNS Révision — Imagine Experts

Application web statique (HTML/JS, aucun build) pour simuler les cotisations sociales des
travailleurs non salariés (TNS) et automatiser la révision comptable annuelle.

## Fonctionnalités

- **Simulateur de cotisations TNS 100 % API officielle URSSAF (aucun moteur local)** :
  `mon-entreprise.urssaf.fr/api/v1/modeles/ti/evaluate` (moteur publicodes `modele-ti`).
  Options : chiffre d'affaires, charges professionnelles, nature d'activité
  (commerciale/artisanale/libérale), imposition (IR/IS), catégorie juridique (EI/EURL), SIREN,
  date de création, ACRE, conjoint collaborateur, plus **situation avancée JSON** pour toute
  autre règle du modèle officiel (zone ZRR, alsace-moselle, saisonnière, RSA, etc.).
  En cas d'erreur API (ex. 429), l'erreur est affichée telle quelle et **aucune estimation
  locale** n'est produite ; les résultats sont mis en cache (localStorage). La réforme de
  l'assiette 2026 (décret n° 2024-688) rend cette API indispensable.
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

Toutes les données métiers restent dans le navigateur (localStorage). Seul le simulateur
appelle l'API publique mon-entreprise.urssaf.fr (aucune donnée client n'y est transmise : seuls
les paramètres de calcul). Le parsing PDF charge pdf.js depuis un CDN.

## Tests contre l'API officielle URSSAF (réseau requis)

```bash
RUN_API_TESTS=1 node --test tests/comparaison-api.test.mjs
```

Valide 6 scénarios réels contre l'API officielle (totaux, détail par nature, cohérence).

## Limites

- Application 100 % statique : pas d'authentification serveur ni de base partagée.
- Les PDF scannés (images) ne sont pas lisibles (pas d'OCR, volontairement).
- Les barèmes sont embarqués et doivent être vérifiés/mis à jour chaque année.
