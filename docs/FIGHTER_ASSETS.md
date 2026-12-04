# Architecture des Assets Visuels, Animations et VFX — ANIME CLASH

## 1. Vue d'ensemble

Les 44 combattants principaux d'**ANIME CLASH** (ainsi que les 23 fiches héritées du registre de compatibilité, soit 67 combattants jouables) disposent chacun d'une identité visuelle complète et différenciée, générée de façon déterministe et optimisée pour mobile Android et navigateur desktop.

Chaque combattant possède :
- Un profil visuel complet dans `src/characters/visual-profiles.ts` (`bodyBuild`, `outfitStyle`, `hairVariant`, `faceMark`, `eyeStyle`, `chestPattern`, `headgear`, `weaponVariant`, `stanceStyle`, `vfx`, `transformed`).
- Une planche de sprites 8×11 (`GRID_COLS = 8`, `GRID_ROWS = 11`, **85 frames réparties sur 23 états d'animation**) rendue via `src/animations/spritesheetGenerator.ts` et ses sous-modules (`src/animations/renderer/*`).
- Une variante transformée dynamique (`isTransformed = true`) avec échange de texture dans `CombatEngine` et restauration automatique à l'expiration.
- Des effets visuels thématiques poolés (`VFXSystem`) pour éviter les allocations mémoire en plein combat sur Android milieu de gamme.

## 2. Arborescence des ressources par personnage

Chaque combattant est indexé sous `assets/fighters/<fighter-id>/` et référencé par `src/assets/fighterAssetsRegistry.ts` :

```text
assets/fighters/<fighter-id>/
├── metadata/
│   └── fighter.meta.json       # Identité, univers, statut d'intégration, liens relatifs
├── sprites/
│   └── sprite-spec.json        # Résolutions (144/192/224), grille 8x11, ancrage [0.5, 0.91], palette & visualProfile
├── animations/
│   └── animations.json         # Posture (stanceStyle), 23 pistes d'animation, FPS, durées, hurtbox & frame data
└── vfx/
    └── vfx-profile.json        # Thème VFX, style de projectile, style de slash, aura et configuration de transformation
```

## 3. Spécification des Spritesheets (8×11 — 23 États)

| État | Frames | FPS | Boucle | Rôle |
| --- | ---: | ---: | :---: | --- |
| `idle` | 4 | 7 | Oui | Garde/posture de repos adaptée au `stanceStyle` |
| `walk` | 6 | 12 | Oui | Déplacement avant |
| `walk_back` | 4 | 11 | Oui | Recul tactique / garde mobile |
| `run` | 4 | 14 | Oui | Sprint / dash |
| `jump` | 3 | 12 | Non | Saut ascendant |
| `fall` | 2 | 10 | Oui | Chute aérienne |
| `landing` | 2 | 14 | Non | Réception au sol |
| `crouch` | 2 | 8 | Oui | Posture basse |
| `guard` | 2 | 10 | Oui | Garde + bouclier énergétique |
| `light` | 4 | 18 | Non | Attaque rapide (Carré) |
| `medium` | 4 | 16 | Non | Coup intermédiaire / attaque en course rapide |
| `heavy` | 5 | 15 | Non | Attaque puissante / projection (Triangle) |
| `combo` | 6 | 18 | Non | Enchaînement multi-coups |
| `special` | 5 | 15 | Non | Technique spéciale |
| `ultimate` | 6 | 14 | Non | Attaque ultime |
| `transform` | 4 | 12 | Non | Activation de transformation |
| `transform_end` | 3 | 12 | Non | Retour à la forme de base |
| `hit` | 3 | 14 | Non | Réaction d'impact |
| `knockback` | 3 | 12 | Oui | Projection aérienne |
| `knockdown` | 3 | 10 | Non | Mise au sol |
| `getup` | 3 | 11 | Non | Relèvement |
| `victory` | 4 | 8 | Oui | Pose de victoire |
| `defeat` | 3 | 6 | Non | Pose de défaite / K.O. |

- **Ancrage normalisé** : `[0.5, 0.91]` aligné sur `GROUND_Y = -2.45` via `geo.translate(0, spriteSize * 0.41, 0)`.
- **Cache LRU** : `SpritesheetBank` conserve jusqu'à 16 planches en mémoire vidéo et génère la variante transformée à la demande sous la clé `<id>_<cellSize>_tf`.

## 4. Système VFX Poolé par Combattant

`VFXSystem` mutualise des pools préchauffés de particules, ondes de choc, arcs de tranche, lignes de vitesse et faisceaux :
- `spawnSlashArc(x, y, facing, colorHex, scale, style)` : adapte les arcs selon `arc`, `cross`, `crescent`, `water`, `lightning`, `flame`, `petals`, `impact`.
- `spawnProjectileTrail(x, y, theme, primaryHex, accentHex)` : traînée de particules liée à la géométrie du projectile (`energy_orb`, `crescent_wave`, `kunai_shard`, `fireball`, `bullet_tracer`, `petal_storm`, `spatial_cube`).
- `spawnThemedBurst(...)` / `spawnAuraTick(...)` / `spawnVictoryVFX(...)` : explosions d'énergie, auras de transformation et effets de victoire propres à chaque combattant.

## 5. Vérification et Tests

Exécuter la suite complète :
```bash
npm test
npm run lint
npm run build
```
Les tests d'assets se trouvent dans `tests/fighterAssets.test.ts`.
