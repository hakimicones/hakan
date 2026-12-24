# **1. Présentation du projet**

**Hakan Travel & Tourism**

**Node.js**

Node.js 20.6+ · JavaScript · API Volz B2B

| Élément             | Information             |
| --------------------- | ----------------------- |
| Branche principale    | `main`                |
| Version déclarée    | 1.0.1                   |
| Dépendances externes | Aucune                  |
| Backend               | Node.js natif           |
| Interface             | HTML / CSS / JavaScript |
| API externe           | Volz                    |
| Langues               | Français / Arabe       |
| Stockage              | Fichiers JSON           |
| Administration        | `/admin`              |

**Ce que fait l'application :**

- Recherche de billets d'avion.
- Réservation aller-retour, aller simple et multi-destinations.
- Connexion à l'API Volz.
- Gestion des tarifs et des marges par compagnie.
- Gestion des commandes et des paiements.
- Téléchargement des passeports.
- Suivi des demandes clients.
- Gestion administrative et journal d'audit.
- Notifications Telegram.

Le projet possède déjà une base fonctionnelle assez complète pour une agence de voyages.

# **2. Analyse de l'architecture**

L'architecture est volontairement légère :

**Interface client**

HTML · CSS · JavaScript

HTTP / API REST

**Serveur Node.js**

server.js · Validation · Commandes · Administration

**volz.js**

Signature HMAC · API Volz

**data/**

Commandes · Paramètres · Fichiers

**API Volz B2B**

Disponibilités · Prix · Documents · Réservations

### **Points positifs**

- Séparation du client API Volz et de la logique métier.
- Utilisation de fonctions natives Node.js, sans dépendances inutiles.
- Validation des données côté serveur.
- Gestion des quotas de l'API externe.
- Cache des prix et des recherches.
- Prise en compte des fuseaux horaires.
- Tests automatisés présents dans le dépôt.

Cette architecture est simple à déployer et relativement facile à maintenir pour une petite application.

# **3. Audit de sécurité**

C'est la partie la plus importante, car ton application manipule des données personnelles et des documents de voyage.

Points positifs

J'ai relevé plusieurs bonnes pratiques dans `server.js` :

| Protection                                 | Mon constat                                   |
| ------------------------------------------ | --------------------------------------------- |
| Validation des entrées                    | Présente                                     |
| Protection contre les requêtes excessives | Présente                                     |
| Vérification des fichiers                 | Type MIME et signature binaire                |
| Limitation des uploads                     | Présente                                     |
| Protection contre le timing attack         | Comparaison avec `timingSafeEqual`          |
| Sauvegarde des commandes                   | Fichier temporaire et backup                  |
| Protection contre le clickjacking          | Présente                                     |
| Protection XSS                             | Échappement HTML utilisé dans l'interface   |
| Protection des erreurs de réservation     | État `check` en cas de résultat incertain |

### **Les problèmes à traiter**

Critique

**Données personnelles non chiffrées**

Les numéros de passeport, dates de naissance, coordonnées et autres informations des voyageurs sont conservés dans `orders.json`.

Les scans bénéficient de permissions de fichiers restrictives, mais je n'ai pas identifié de chiffrement des données au repos.

**Recommandation :** chiffrer les données sensibles avec AES-256-GCM et protéger les clés séparément des fichiers.

Élevé

**Authentification administrateur**

L'administration utilise HTTP Basic Authentication.

C'est acceptable derrière HTTPS, mais le mot de passe est réutilisé à chaque requête. Il faut impérativement imposer HTTPS et renforcer la gestion des sessions et des accès administrateurs.

**Recommandation :** envisager une authentification par session sécurisée, avec expiration, déconnexion et protection CSRF.

Élevé

**Stockage JSON**

Les commandes sont stockées dans `orders.json`.

Le système possède une sauvegarde `.bak`, ce qui est positif, mais les écritures synchrones et l'absence de transactions peuvent devenir problématiques avec plusieurs commandes simultanées ou plusieurs instances Node.js.

**Recommandation :** migrer vers SQLite dans un premier temps, puis PostgreSQL si le volume augmente.

À améliorer

**Politique de conservation des données**

Les scans ont une durée de conservation configurable, mais les données des commandes restent conservées dans le fichier JSON.

Il faut définir une politique de conservation pour les passeports, les données personnelles, les sauvegardes et les journaux.

À améliorer

**Content Security Policy**

La CSP autorise `unsafe-inline` pour JavaScript et CSS.

Cela réduit l'efficacité de la protection contre certaines injections XSS.

**Recommandation :** migrer progressivement vers des scripts externes et des nonces CSP.

Un point important : le projet mentionne la conformité à la loi algérienne 18-07. La présence de protections techniques ne suffit pas à démontrer cette conformité. Il faut aussi examiner les procédures de traitement, les accès, les durées de conservation et les transferts de données, notamment vers Telegram et Volz.

# **4. Qualité du code et logique métier**

J'ai particulièrement apprécié certains choix dans le développement.

| Élément                                 | Évaluation   |
| ----------------------------------------- | ------------- |
| Signature HMAC-SHA256 Volz                | Très bon     |
| Gestion des quotas API                    | Très bon     |
| Validation des voyageurs                  | Très bon     |
| Normalisation des téléphones algériens | Très bon     |
| Gestion des dates et fuseaux horaires     | Très bon     |
| Gestion des erreurs de réservation       | Très bon     |
| Gestion des marges par compagnie          | Très bon     |
| Gestion des demandes clients              | Bon           |
| Persistance des commandes                 | À améliorer |

### **Un point particulièrement bien conçu**

Dans `bookOrder()`, tu as prévu un état intermédiaire `booking`.

C'est une bonne décision.

Pourquoi ?

Imagine ce scénario :

1. Le client passe une commande.
2. Ton serveur envoie la réservation à Volz.
3. Volz réalise la réservation.
4. La connexion réseau est interrompue avant que ton serveur reçoive la réponse.

Sans précaution, ton application pourrait tenter une deuxième réservation et créer un doublon.

Ton code prévoit un état `check` pour les résultats incertains. C'est une bonne protection métier.

### **Les tests**

Tu disposes de deux suites principales :

- `test/server.test.js`
- `test/volz.test.js`

Elles couvrent notamment la validation des données, la signature HMAC, les limites API, les tarifs et plusieurs scénarios HTTP.

C'est un excellent point de départ.

Attention cependant : j'ai inspecté les tests présents dans GitHub, mais je n'ai pas exécuté `npm run check`. Je ne peux donc pas certifier que tous passent actuellement.

# **5. Performances et évolutivité**

Pour le moment, l'application est adaptée à une petite agence, mais plusieurs éléments méritent une attention particulière avant une montée en charge.

| Composant           | Situation actuelle      | Évolution recommandée      |
| ------------------- | ----------------------- | ---------------------------- |
| Base de données    | JSON                    | SQLite / PostgreSQL          |
| Cache               | Mémoire Node.js        | Redis si plusieurs instances |
| Fichiers passeports | Stockage local          | Stockage privé chiffré     |
| Limitation API      | Mémoire locale         | Limitation distribuée       |
| Logs                | Console                 | Système centralisé         |
| Notifications       | Telegram                | File de tâches              |
| Tests               | Tests unitaires et HTTP | CI/CD et tests E2E           |

Un autre point : les caches, les offres temporaires et les limites de requêtes sont stockés en mémoire. Si tu lances plusieurs instances du serveur, elles ne partageront pas ces informations.

# **6. Mes recommandations prioritaires**

Voici l'ordre dans lequel je travaillerais sur ton projet.

## **Feuille de route technique**

1. **Sécurisation des données**

   Priorité maximale

   - Chiffrement des passeports et données sensibles.
   - Gestion des accès administrateurs.
   - Protection HTTPS obligatoire.
   - Politique de conservation des données.
2. **Fiabilisation des réservations**

   - Gestion des doublons et idempotence.
   - Transactions pour les changements de statut.
   - Gestion des interruptions et reprises.
   - Vérification systématique des réservations incertaines.
3. **Amélioration de la base de données**

   - Migration vers SQLite.
   - Indexation des commandes.
   - Historique des modifications.
   - Transactions et sauvegardes automatisées.
4. **Amélioration de l'architecture**

   - Séparer les routes, services et modèles.
   - Séparer les services Volz et Telegram.
   - Centraliser les validations.
   - Centraliser la gestion des erreurs.
5. **Automatisation et tests**

   - GitHub Actions.
   - Tests de sécurité.
   - Tests de réservation.
   - Tests de charge.
   - Vérifications avant déploiement.

# **7. Les fichiers que je recommande de faire évoluer**

Voici les fichiers les plus importants pour les prochaines améliorations :

| Fichier                 | Travail                                   |
| ----------------------- | ----------------------------------------- |
| `server.js`           | Réduire la responsabilité du fichier    |
| `volz.js`             | Conserver et renforcer la couche API      |
| `setup.js`            | Améliorer la configuration initiale      |
| `public/admin.html`   | Sécuriser et améliorer l'administration |
| `public/index.html`   | Améliorer l'expérience client           |
| `test/server.test.js` | Ajouter des scénarios critiques          |
| `test/staging.js`     | Fiabiliser les tests avec Volz            |

Liens directs :

- [Serveur principal](https://github.com/hakimicones/hakan/blob/main/server.js?utm_source=chatgpt.com)
- [Client Volz](https://github.com/hakimicones/hakan/blob/main/volz.js?utm_source=chatgpt.com)
- [Administration](https://github.com/hakimicones/hakan/blob/main/public/admin.html?utm_source=chatgpt.com)
- [Tests serveur](https://github.com/hakimicones/hakan/blob/main/test/server.test.js?utm_source=chatgpt.com)

# **8. Mon verdict**

# **Mon appréciation globale**

Bonne base technique

Ton projet est bien plus qu'un simple formulaire de réservation. Il possède déjà une véritable logique métier, une gestion des commandes, une intégration API et une interface d'administration.

**Ses trois principales forces :**

- La logique métier de réservation.
- L'intégration technique de Volz.
- Les validations et les protections déjà présentes.

**Ses trois principales faiblesses :**

- Le stockage des données sensibles.
- La persistance JSON.
- La gestion de l'authentification administrateur.

Je ne recommande pas de réécrire entièrement ton application. 

Je recommande de conserver sa logique métier et de renforcer progressivement son architecture.
