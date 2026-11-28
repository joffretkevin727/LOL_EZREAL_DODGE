# LoL Dodge & Ezreal — Simulateur 3D

Un jeu d'entraînement 3D web inspiré de *League of Legends* (type **LoL Dodge / Skillshot Trainer**), centré sur le kit d'**Ezreal**. Développé en **TypeScript**, **Three.js** et **Vite** avec une architecture strictement découplée entre la simulation gameplay et le rendu 3D.

---

## Fonctionnalités

### Gameplay & Kit d'Ezreal
- **Déplacement & Auto-attaque :** Pathing fluide au sol et poursuite/attaque automatique sur cible au clic droit.
- **Passif (*Force grandissante*) :** Chaque sort qui touche confère un cumul de vitesse d'attaque (+10 % par cumul, jusqu'à 5 cumuls pendant `6s`). L'anneau au sol passe doré à 5 cumuls.
- **A / Q (*Tir mystique*) :** Skillshot linéaire rapide qui réduit tous les temps de recharge actifs de `1.5s` à l'impact.
- **Z / W (*Flux essentiel*) :** Orbe qui marque le premier ennemi touché (`4s`). La prochaine attaque ou compétence d'Ezreal fait détoner la marque pour des dégâts bonus.
- **E (*Transfert arcanique*) :** Téléportation instantanée (blink) vers le curseur suivie d'un tir automatique qui **priorise la cible marquée par Z/W** à portée.

### Vagues & IA Ennemie
- **Robots Mêlée (rouges) :** Poursuivent Ezreal et déclenchent une frappe de zone circulaire télégraphiée au sol.
- **Robots Tireurs (violets) :** Maintiennent leur distance et tirent des skillshots linéaires télégraphiés au sol.
- **Progression & Score :** Vagues de difficulté croissante, compteur de kills, détection d'esquives (*near-miss*) et écran de fin de partie.

### Caméra & Rendu 3D
- Caméra isométrique fidèle aux sensations *League of Legends* (verrouillage, centrage, edge-scroll, glissement au clic molette, zoom).
- Intégration du modèle 3D d'Ezreal au format `.glb` avec `THREE.AnimationMixer` (animations `idle`, `run`, `attack`, `spell1/2/3`, `death`) et fallback automatique sur un avatar géométrique si le fichier est absent.

---

## Contrôles

| Action | Touche / Souris |
| :--- | :--- |
| Déplacer / Attaquer un ennemi | **Clic droit** (simple ou maintenu) |
| Tir mystique | **A** (AZERTY) / **Q** (QWERTY) |
| Flux essentiel | **Z** (AZERTY) / **W** (QWERTY) |
| Transfert arcanique (Blink) | **E** |
| Arrêt net | **S** |
| Glisser la caméra | **Clic molette maintenu** |
| Verrouiller / Libérer la caméra | **Y** |
| Centrer sur Ezreal | **Espace** (maintenu) |
| Zoomer / Dézoomer | **Molette** |
| Recommencer la partie | **R** |

---

## Architecture du Projet

La simulation (`src/core/`) fonctionne à pas fixe (`60 Hz`) sur un plan 2D `(x, z)` et ne possède **aucune dépendance à Three.js**. Le moteur de rendu (`src/render/`) lit l'état de la simulation pour projeter les entités, effets et animations en 3D.

```
lol-ezreal-dodge/
├── index.html
├── package.json
├── tsconfig.json
├── public/
│   └── models/
│       └── ezreal.glb             # Modèle 3D skinné + animations (optionnel, fallback inclus)
└── src/
    ├── main.ts                    # Point d'entrée et boucle principale
    ├── styles/
    │   └── hud.css                # Feuille de style du HUD
    ├── core/                      # Cœur simulation (0 dépendance Three.js)
    │   ├── math/
    │   │   └── Vec2.ts
    │   ├── engine/
    │   │   ├── Config.ts          # Constantes d'équilibrage
    │   │   ├── Types.ts           # Contrats d'état, commandes et événements
    │   │   ├── Simulation.ts      # Orchestrateur principal
    │   │   └── WaveDirector.ts    # Gestion des vagues et spawns
    │   └── systems/
    │       ├── PlayerSystem.ts    # Déplacements, AA, sorts Q/W/E
    │       ├── EnemySystem.ts     # IA ennemie, séparation, télégraphies
    │       └── ProjectileSystem.ts# Trajectoires, collisions, esquives
    ├── input/
    │   └── InputController.ts     # Raycasting au sol, clavier et souris
    ├── render/                    # Couche rendu Three.js
    │   ├── SceneManager.ts
    │   ├── LolCameraController.ts
    │   ├── avatars/
    │   │   ├── AvatarView.ts
    │   │   ├── PlaceholderAvatarView.ts
    │   │   └── GltfEzrealView.ts  # Chargement .glb + AnimationMixer
    │   ├── entities/
    │   │   └── EntityRenderer.ts  # Robots, barres de PV, projectiles
    │   └── effects/
    │       ├── ClickIndicator.ts
    │       ├── TelegraphRenderer.ts
    │       └── VfxManager.ts
    └── ui/
        └── HudController.ts       # HUD, cooldowns, dégâts flottants, Game Over
```

## Installation & Lancement

Commandes :

# Installer les dépendances
npm install

# Lancer le serveur de développement
npm run dev

# Compiler et vérifier le typage TypeScript pour la production
npm run build
