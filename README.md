# ANIME CLASH

Prototype de jeu de combat 2D en vue latérale, réalisé avec Three.js.

## Lancer le prototype

Ouvrez `index.html` dans un navigateur avec une connexion Internet. Three.js est chargé depuis jsDelivr.

Pour lancer un serveur local :

```bash
python -m http.server 8000
```

Puis ouvrez http://localhost:8000.

## Commandes

| Touche | Action |
| --- | --- |
| A / D | Déplacement |
| W | Saut |
| J | Attaque |
| K | Attaque spéciale |
| L | Attaque ultime |
| I | Garde |
| R | Recommencer |

## Fonctionnalités actuelles

- Combat 1 contre 1 contre une IA simple
- Quatre combattants prototypes, avec déblocage progressif
- Attaques de mêlée, projectiles et attaque ultime
- Santé, énergie, jauge ultime et chronomètre
- Mode tournoi
- Rendu Three.js avec caméra orthographique

## Feuille de route

1. Remplacer les formes provisoires par des spritesheets Chibi dessinées.
2. Ajouter les animations idle, marche, saut, attaque, dégâts et KO.
3. Construire un système de hitboxes/hurtboxes et de combos.
4. Ajouter les écrans titre, sélection de combattant et sélection d'arène.
5. Améliorer l'IA et l'équilibrage.

Les combattants actuels sont des créations originales provisoires. L'utilisation commerciale de personnages, noms, apparences ou pouvoirs de franchises manga nécessite les autorisations correspondantes.
