# Hakan Travel and Tourism — billetterie aérienne (API Volz)

Application Node.js 22.13+ (base SQLite intégrée) **sans dépendance externe**.

## Démarrage rapide

```bash
npm run setup      # crée .env (masque les secrets, staging par défaut)
npm start          # démarre node --env-file=.env server.js
npm run check      # vérifie la syntaxe + tests Volz et serveur (hors réseau)
```

- Site client : `http://localhost:3000`
- Administration : `http://localhost:3000/admin` (identifiant : `admin`)

## Fonctionnalités

### Interface client (`/`)
- Recherche **aller-retour**, **aller simple**, et **multi-destinations** (ajout et suppression de 2 à 4 trajets).
- Autocomplétion des aéroports (AR/FR, navigation clavier, positionnement dynamique, code Bakou corrigé en `GYD`).
- Changement de langue **AR (RTL) / FR (LTR)** par clés de traduction (`public/i18n.js`).
- Filtrage par compagnie aérienne avec le meilleur prix.
- Validation avant appel à Volz (noms latins incluant `'`, téléphone algérien normalisé côté serveur, dates calendaires indépendantes du fuseau horaire, alerte si le passeport expire dans moins de 6 mois).
- Onglet **Suivre ma demande** (`/api/track`) + envoi de demandes de **changement, annulation, remboursement ou autre** (`/api/request`).

### Administration (`/admin`)
- Recherche, filtre par statut, filtre « demandes ouvertes » et pagination (`X-Total-Count`).
- Affichage complet : `PNR`, `Volz ID`, `payment_order`, coût à la réservation, avertissement d'expiration passeport, **demandes clients** avec bouton « إغلاق الطلب », et **journal d'audit (`history`)**.
- Onglet **Calendrier des prix** (`/api/admin/calendar`, coûts Volz nets sans marge).
- Affichage du détail d'erreur Volz côté admin uniquement (`detail`).

## Correctifs majeurs appliqués
1. **Sécurité / DoS** : ajout de `/api/order` aux limites de tentatives par IP et vérification préalable de `Content-Length`.
2. **Prototype pollution** : validation stricte de l'index entier `i` pour `request_done` (bloque `__proto__` / `constructor`).
3. **Prix à la réservation** : lorsque l'admin accepte une hausse de coût (`accept`), `rec.price` et `platform_total` sont mis à jour de manière cohérente (avec sauvegarde de `originalPrice`).
4. **Fuseaux horaires** : comparaison sur date calendaire `YYYY-MM-DD` (empêche le décalage d'un jour sur l'âge et l'expiration du passeport).
5. **Validation `.env`** : vérification stricte de `MARKUP_DZD`, `SCAN_RETENTION_DAYS`, `PORT` et `VOLZ_BASE_URL` au démarrage.
6. **Téléphone algérien** : normalisation centralisée côté serveur (`normalizePhone`) gérant espaces, tirets, parenthèses, `213`, `00213`, `+213 05...` et chiffres arabes.
7. **Quotas Volz** : vérification de `canBook()` et `uploadSlotsLeft()` avant tout upload de passeport, et validation de `uuid` retourné.
8. **Qualité & maintenance** : code lisible et formaté, cache statique avec `ETag`, lecture asynchrone des scans, `purgeScans()` en une seule sauvegarde, et suite complète de tests (`test/server.test.js` et `test/volz.test.js`).
9. **Audit complémentaire (v1.0.1)** :
   - Upload incrémental des passeports (`uploadSlotsLeft` / `uploadRetryAfterSec` + `Retry-After`) afin que les commandes de **4+ voyageurs** ne soient plus bloquées définitivement par la limite Volz (3 uploads/min).
   - Limite de corps `/api/order` fixée à 40 MB (les photos sont réduites côté client) (avec plafond de 2 lectures simultanées) pour les familles jusqu'à 18 voyageurs (9 adultes + 9 bébés).
   - Nouveau endpoint admin `POST /api/admin/upload-scan` + sélecteur dans `/admin` pour ajouter/remplacer un scan de passeport si `documentMediaRequired` passe à `true` après coup.
   - Champ `nationality` (code ISO 2 lettres, défaut `DZ`) par voyageur au lieu de `DZ` codé en dur.
   - Retrait de `municipality` du payload `contact` envoyé à Volz (conservé localement pour la livraison).
   - Validation stricte de `searchId`, `adults`/`children`/`infants`, `gender`, `normalizeName()`, garde-fous sur les segments malformés, correction de `addMonths()` en fin de mois, réutilisation du cache `/api/price`, `originalPrice` affiché dans `/api/track`.
   - `GET /health`, arrêt propre (`SIGTERM`/`SIGINT`) attendant la fin des réservations en cours, blocage `429` sur les tentatives de connexion admin répétées, pagination auto-corrigée et boutons réactivés en cas d'erreur réseau dans `/admin`.
   - Avertissement dans les logs si Volz renvoie `timestamp expired` (rappel NTP ±300 s).

## Avant la mise en production
1. Tester sur le **staging Volz** (`https://api.b2b.dev.volz.app/v1/`) : `payment_method`, `city_id` (vérifier chaîne vs entier), `VOLZ_INFANT_TYPE`, `SEARCH_ID_FIELD` (`uuid` vs `search_code`), devise (`DZD`), support de `Accept-Language: ar`, et comportement de `immediate_processing=false`.
2. Maintenir l'horloge du serveur synchronisée via **NTP** (rejet ±300 s par Volz).
3. Utiliser **HTTPS obligatoire** (Nginx/Caddy) avec `TRUST_PROXY=1` (port Node non exposé publiquement).
4. Sauvegarder régulièrement `data/` et vérifier la conformité à la loi algérienne 18-07 (données personnelles / passeports, y compris notifications Telegram).
5. En cas de fort trafic, migrer vers PostgreSQL et les uploads vers `multipart/form-data`.

## Marge par compagnie (v6)

- Marge générale + marge par compagnie, réglables dans l'onglet « هامش الربح » de l'administration (stockées dans `data/settings.json`).
- Si le vol combine plusieurs compagnies, la marge la plus élevée s'applique. La marge est ajoutée **par voyageur** (adultes + enfants ; bébés seulement si l’option est cochée dans l’admin).
- `MARKUP_DZD` ne sert que de valeur initiale de la marge générale.
- Test réel sur staging : `npm run staging` (lecture seule ; `--book` crée une option factice). Vérifier `staging-report.json` avant de le partager.
- Annulation d'une commande avec option : l'option Volz doit être annulée à la main (alerte Telegram + bandeau rouge dans l'admin).

## Base de données
- `data/hakan.db` (SQLite) : commandes, réglages, codes promo. Les anciens `orders.json`, `settings.json` et `promos.json` sont importés au premier démarrage puis renommés `*.migrated` (à supprimer après vérification : ils contiennent des données personnelles).
- `data/backups/` : une copie par jour, sept conservées, sur le même disque. Copier aussi `data/` hors du serveur. Les scans restent dans `data/files/`.
