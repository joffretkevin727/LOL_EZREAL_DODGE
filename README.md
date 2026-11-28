# LoL Dodge & Ezreal — Simulateur d'Entraînement 3D

Un simulateur 3D web fidèle aux sensations de *League of Legends* (type **LoL Dodge / Skillshot & Kiting Trainer**), centré sur le kit complet d'**Ezreal**. Développé en **TypeScript**, **Three.js** et **Vite** avec une architecture strictement découplée entre la simulation gameplay et le moteur de rendu 3D.

---

## Fonctionnalités

### Kit Complet d'Ezreal & Mécaniques MOBA
- **Déplacement & Auto-attaque :** Pathing fluide au sol (clic droit simple ou maintenu) et poursuite/attaque automatique sur cible.
- **Attack-Move :** `Shift + Clic droit` (instantané) ou `X + Clic gauche` (avec affichage du cercle de portée d'auto-attaque) pour faciliter le *kiting / orbwalking*.
- **Passif (*Force grandissante*) :** Chaque sort qui touche confère un cumul de vitesse d'attaque (+10 % par cumul, max 5 cumuls, durée `6s`). L'anneau au sol passe doré à 5 cumuls.
- **A / Q (*Tir mystique*) :** Skillshot linéaire rapide qui réduit tous les temps de recharge actifs (`Q`, `W`, `E`, `R`) de `1.5s` à l'impact.
- **Z / W (*Flux essentiel*) :** Orbe qui marque le premier ennemi touché (`4s`). La prochaine attaque ou compétence fait détoner la marque pour des dégâts bonus et **rend du mana**.
- **E (*Transfert arcanique*) :** Blink instantané vers le curseur suivi d'un tir automatique qui **priorise la cible marquée par Z/W** à portée.
- **R (*Barrage térébrant*) :** Ultime traversant à longue portée (dégâts réduits de 10 % par cible traversée, minimum 50 %).
- **Flash (`D` ou `F`) :** Téléportation instantanée sans temps d'incantation, utilisable même pendant un cast (ex. combo `R -> Flash`).
- **Progression (Niveaux 1 à 18) :** Gestion des PV, du **Mana** (coût des sorts + régénération), de l'XP, des dégâts d'attaque (AD), de la vitesse d'attaque (AS) et de l'**Ability Haste (CDR)**.

### Modes de Jeu & Difficultés
- **Survie :** Vagues progressives mêlant robots mêlée (frappe de zone circulaire télégraphiée) et robots tireurs (skillshots linéaires télégraphiés).
- **Pure Dodge :** 100 % tireurs de skillshots pour travailler les réflexes d'esquive.
- **Entraînement (Sandbox) :** 3 mannequins statiques à PV régénératifs pour pratiquer les combos (`W -> E -> Q -> AA`).
- **4 Difficultés :** *Facile*, *Normal*, *Difficile*, *Challenger* (ajuste PV, vitesse, fréquence de spawn et durée des télégraphies).
- **Niveau configurable :** Choix du niveau de départ (`1` à `18`) et activation/désactivation de la montée de niveau en partie.

### Interface, Menus & Paramètres (sauvegardés)
- **Menu Principal & Menu Pause (`Échap`)** superposés à la scène 3D.
- **Dock HUD style LoL :** Panneau **Stats & XP** (gauche), **Sorts + Barres PV/Mana** (centre), **Emplacements d'objets** (droite).
- **Paramètres persistants (`localStorage`) :**
  - Mode de lancement : **Quick Cast avec indicateur** (maintien = portée/trajectoire au sol, relâchement = tir) ou **Quick Cast instantané**.
  - Taille du HUD (`70 %` à `130 %`) et affichage/masquage du coût en mana des sorts.
  - Caméra verrouillée par défaut, vitesse de défilement aux bords et activation des ombres dynamiques.

### Rendu 3D & Caméra
- **Caméra LoL :** Verrouillage (`Y`), centrage (`Espace`), glissement libre au **clic molette**, défilement aux bords (*edge-scroll*) et zoom molette.
- **Modèle 3D `.glb` :** Chargement d'Ezreal avec `THREE.AnimationMixer` (`idle`, `run`, `attack1/2`, `spell1/2/3/4`, `death`) et fallback automatique sur un avatar géométrique si le fichier est absent.
- **Lisibilité :** Barres de PV ennemies orientées en permanence face à la caméra (*billboarding*), indicateurs de portée au sol et chiffres de dégâts/esquives flottants.

---

## Comment fonctionne l'application

Le projet repose sur un principe de **découplage strict (Simulation-First)** : la logique de jeu ne dépend d'aucune bibliothèque 3D. Cela garantit des hitboxes fiables, facilite l'ajout de modes de jeu et évite que les transformations 3D (échelle, squelette, axes) n'affectent le gameplay.

### 1. Flux de données d'une frame
À chaque rafraîchissement d'écran (`requestAnimationFrame` dans `src/main.ts`), le cycle suit toujours le même sens :

```text
[ 1. Entrées (InputController) ]
   │  Convertit les clics souris (raycast sur le plan y = 0) et touches clavier
   │  en commandes métier (RIGHT_CLICK, ATTACK_MOVE, CAST, STOP, RESTART).
   ▼
[ 2. Simulation à pas fixe 60 Hz (src/core/) ]
   │  Simulation.ts orchestre dans l'ordre :
   │   • PlayerSystem     : timers, mana, déplacement, auto-attaque, sorts Q/W/E/R/Flash
   │   • WaveDirector     : rythme des vagues et spawn selon le mode et la difficulté
   │   • EnemySystem      : IA (poursuite, windup, séparation) et télégraphies au sol
   │   • ProjectileSystem : trajectoires, collisions, détonation W, esquives et XP
   │  Met à jour GameState et émet des événements ponctuels (HIT, BLINK, FLASH, DODGE...).
   ▼
[ 3. Projection Visuelle & UI (src/render/ & src/ui/) ]
   ├─ SceneManager    : lit GameState en lecture seule pour synchroniser les meshes 3D,
   │                    les animations (AnimationMixer), les télégraphies et la caméra.
   ├─ VfxManager      : consomme les événements pour jouer les anneaux/impacts visuels.
   └─ HudController   : met à jour les barres PV/Mana, cooldowns, stats et textes flottants.
```

### 2. Repère & Hitboxes 2D
- Toute la physique gameplay est calculée sur le **plan horizontal `(x, z)`** (1 unité monde ≈ 100 unités *League of Legends*).
- Les collisions utilisent des tests cercle-cercle simples et déterministes, indépendants du maillage 3D affiché.

### 3. Abstraction de l'Avatar 3D (`AvatarView`)
- Le rendu du champion est isolé derrière l'interface `AvatarView` (`sync(playerState, dt)`).
- La simulation expose uniquement un état logique (`IDLE`, `MOVE`, `ATTACK`, `CAST_Q`... `CAST_R`).
- `GltfEzrealView` charge `public/models/ezreal.glb`, calibre automatiquement sa hauteur et sa position au sol (`y = 0`), puis pilote les transitions d'animations avec `fadeIn` / `fadeOut`. Si le `.glb` est absent, `PlaceholderAvatarView` prend le relais sans interrompre le jeu.

### 4. Gestion des États de Partie & Paramètres
- `GameState.phase` contrôle l'état global (`MENU`, `PLAYING`, `PAUSED`, `GAME_OVER`). En mode `MENU` ou `PAUSED`, la simulation se fige tandis que la scène 3D reste affichée en arrière-plan.
- `SettingsStore` synchronise les préférences utilisateur avec `localStorage` et les propage en direct vers `InputController`, `SceneManager` et `HudController`.

---

## Contrôles

| Action | Touche / Souris |
| :--- | :--- |
| Déplacer / Attaquer une cible | **Clic droit** (simple ou maintenu) |
| Attack-Move (instantané) | **Shift + Clic droit** |
| Attack-Move (avec portée) | **X** puis **Clic gauche** |
| Sorts (Tir / Flux / Blink / Ultime) | **A · Z · E · R** (AZERTY) / **Q · W · E · R** (QWERTY) |
| Flash | **D** ou **F** |
| Annuler un indicateur de sort | **Clic droit** ou **S** |
| Arrêt net | **S** |
| Glisser la caméra | **Clic molette maintenu** |
| Verrouiller / Libérer la caméra | **Y** |
| Centrer sur Ezreal | **Espace** (maintenu) |
| Zoomer / Dézoomer | **Molette** |
| Pause | **Échap** |
| Recommencer (écran Défaite) | **Entrée** |

---

## Architecture du Projet

```text
lol-ezreal-dodge/
├── index.html
├── package.json
├── tsconfig.json
├── public/
│   └── models/
│       └── ezreal.glb               # Modèle 3D skinné + animations (optionnel)
└── src/
    ├── main.ts                      # Point d'entrée et boucle principale
    ├── styles/
    │   ├── hud.css                  # Styles du HUD de combat
    │   └── menus.css                # Styles des menus (Principal, Pause, Paramètres)
    ├── core/                        # Cœur simulation (0 dépendance Three.js)
    │   ├── math/
    │   │   └── Vec2.ts
    │   ├── engine/
    │   │   ├── Config.ts            # Constantes des sorts et attaques ennemies
    │   │   ├── Leveling.ts          # Courbe de stats (niv. 1 à 18) et Ability Haste
    │   │   ├── Types.ts             # Contrats d'état, commandes et événements
    │   │   ├── Simulation.ts        # Orchestrateur principal
    │   │   └── WaveDirector.ts      # Gestion des vagues, modes et difficultés
    │   └── systems/
    │       ├── PlayerSystem.ts      # Déplacements, AA, Attack-Move, sorts, mana
    │       ├── EnemySystem.ts       # IA ennemie, séparation, télégraphies
    │       └── ProjectileSystem.ts  # Trajectoires, collisions, esquives, XP
    ├── input/
    │   └── InputController.ts       # Raycasting au sol, Quick Cast, clavier/souris
    ├── render/                      # Couche rendu Three.js
    │   ├── SceneManager.ts
    │   ├── LolCameraController.ts
    │   ├── avatars/
    │   │   ├── AvatarView.ts
    │   │   ├── PlaceholderAvatarView.ts
    │   │   └── GltfEzrealView.ts    # Chargement .glb + AnimationMixer
    │   ├── entities/
    │   │   └── EntityRenderer.ts    # Robots, barres PV billboard, projectiles
    │   └── effects/
    │       ├── ClickIndicator.ts
    │       ├── IndicatorRenderer.ts # Portées et lignes de visée au sol
    │       ├── TelegraphRenderer.ts # Zones d'alerte ennemies au sol
    │       └── VfxManager.ts
    └── ui/
        ├── SettingsStore.ts         # Persistance des réglages (localStorage)
        ├── MenuController.ts        # Menu Principal, Pause et Paramètres
        └── HudController.ts         # Dock HUD (Stats, Sorts, PV/Mana, Objets)
```

---

## Installation & Lancement

### Prérequis
- **Node.js** (v18 ou supérieur)

### Commandes
```bash
# Installer les dépendances
npm install

# Lancer le serveur de développement
npm run dev

# Vérifier le typage TypeScript et compiler pour la production
npm run build
```

### Modèle 3D d'Ezreal
Place le fichier converti au format glTF binaire dans **`public/models/ezreal.glb`**.
- S'il est présent, le jeu charge automatiquement le maillage, ses textures embarquées et ses clips d'animation.
- S'il est absent, le jeu bascule automatiquement sur le `PlaceholderAvatarView` et reste 100 % jouable.