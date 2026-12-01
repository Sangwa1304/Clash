# ANIME CLASH — Édition Shinobi

Jeu de combat 2D Chibi Action multiplateforme propulsé par **Three.js**, **TypeScript**, **Web Audio API** et **Gamepad API**.

## Fonctionnalités principales

- **67 combattants jouables enregistrés** : roster historique conservé et 44 nouvelles fiches de combat intégrées (21 identifiants communs, donc 67 identifiants uniques). Les 8 originaux historiques restent compatibles avec les sauvegardes :
  - **KAITO** (Feu · Katana énergétique · Ultime : *Dragon de Flammes*)
  - **RYUZEN** (Foudre · Dash éclair · Ultime : *Frappe Céleste*)
  - **AKUMA** (Ténèbres · Téléportation abyssale · Ultime : *Explosion Abyssale*)
  - **HIKARI** (Lumière · Lance prismatique · Ultime : *Rayon Solaire*)
  - **KAZE** (Vent · Doubles lames de jade · Ultime : *Tempête de Lames*)
  - **YUKI** (Glace · Éclats boréaux · Ultime : *Blizzard Éternel*)
  - **TEKKO** (Métal · Onde sismique · Ultime : *Impact Titanesque*)
  - **SHIORI** (Illusion · Mirage spectral · Ultime : *Danse des Mille Ombres*)
- **Spritesheets 2D complètes (19 états d’animation)** générées en grille `8×9` transparente avec ancrage au sol : `idle`, `walk`, `run`, `jump`, `fall`, `landing`, `crouch`, `guard`, `light`, `heavy`, `combo`, `special`, `ultimate`, `hit`, `knockback`, `knockdown`, `getup`, `victory`, `defeat`.
- **6 arènes illustrées en parallaxe 2D** : Temple des Ninjas, Ville Futuriste, Volcan Ardent, Forêt Mystique, Arène Céleste, Palais des Ombres.
- **Moteur de combat 60 Hz fixe** : hitboxes/hurtboxes précises, combos, parades parfaites, projectiles, téléportations, ralentissement cinématique sur ultime, screen shake, ondes de choc et gestion des rounds.
- **44 fiches de combat authored** : 17 slots de mouvements, 4 variantes spéciales à commandes distinctes, coûts individuels, jauges à ressources nommées, défense et données d'ultime intégrées au contrat du moteur.
- **5 modes de jeu** : Combat Rapide, Tournoi (déblocages sauvegardés), Histoire (chapitres & dialogues), Entraînement (hitboxes debug & mannequin), Survie.
- **Audio synthétique Web Audio API** : 27 effets sonores ninja/combat/pouvoirs/UI et 7 thèmes musicaux adaptatifs avec réglages de volume séparés.
- **Compatibilité multiplateforme** :
  - **Android Portrait 9:16** : joystick virtuel gauche + boutons multipoint tactiles droite sans défilement accidentel.
  - **Windows Clavier** : `A`/`D` (déplacement, double-tap pour sprinter), `W` (saut/double saut), `S` (accroupi), `J` (léger/combo), `K` (lourd), `U` (spéciale), `I` (garde/parade), `L` (ultime), `Échap` (pause) — entièrement configurable.
  - **Sony DualShock 4 / DualSense** : stick analogique + croix directionnelle, Croix (saut), Carré (attaque rapide), Triangle (attaque puissante), Rond (garde/contre), L1 (spéciale secondaire), R2 (ultime secondaire), Options (pause), détection automatique et vibrations haptiques.

## Architecture du projet

```text
/src
  /core          Types, sauvegarde LocalStorage, profils qualité Android, chargeur d'assets
  /characters    Registre de 67 combattants jouables, 44 fiches de combat authored, stats, frame data, ressources et profils de commandes
  /animations    Générateur de spritesheets Chibi cel-shading (19 animations) et animateur UV
  /stages        6 arènes illustrées avec couches de parallaxe et particules atmosphériques
  /combat        Moteur 60 Hz, ComboSystem par personnage, hitboxes/hurtboxes, parades, projectiles, KO, rounds
  /effects       Particules, arcs de lame, ondes de choc, speedlines, flash et camera shake
  /ai            IA tactique 3 niveaux (Facile, Normal, Difficile)
  /audio         Synthétiseur Web Audio API (SFX ninja/combat + musiques d'arène et menu)
  /controls      Clavier configurable, Gamepad API DualShock/DualSense, Tactile multipoint
  /tournament    Progression Tournoi, Histoire et Survie
  /ui            Menus complets, HUD de combat, deck tactile portrait 9:16
/assets
  /characters    Manifeste spritesheets
  /stages        Manifeste arènes
  /sounds        Manifeste SFX
  /music         Manifeste musiques
  /ui            Emblème SVG
```

## Lancement et déploiement

```bash
# Installer les dépendances
npm install

# Lancer en développement (port 3000)
npm run dev

# Compiler pour la production (dist/)
npm run build

# Servir le build de production avec Express (port 3000)
npm start
```


## Commandes universelles et combos par combattant

| Touche | Action de base |
|---|---|
| □ Carré | Attaque rapide |
| △ Triangle | Attaque puissante |
| ○ Rond | Garde / contre |
| ✕ Croix | Saut |

Le moteur normalise les entrées clavier, tactile et manette dans ce vocabulaire. Chaque fiche de combattant reçoit un profil de commandes avec des séquences distinctes pour sa spéciale, son ultime, son contre, sa permutation, sa projection et, si disponible, sa transformation. Les coûts en énergie/jauge et les fenêtres temporelles sont évalués avant l'exécution. Les combinaisons ne sont pas des raccourcis globaux attachés définitivement à un bouton.

## Vérifications automatisées

Une GitHub Actions workflow exécute `npm ci`, `npm run lint`, `npm test` et `npm run build` sur les pull requests et les pushes. Les résultats doivent être consultés sur l'exécution Actions du commit concerné.
