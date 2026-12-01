# Anime Clash — combat data integration

## Branch
`feat/complete-44-fighters` (base: `main`). All changes in this feature are isolated from the default branch.

## Files
- `src/characters/combat-schema.ts`: engine-agnostic TypeScript contracts.
- `src/characters/fighter-roster.ts`: 44 stable fighter IDs, 17 move slots per fighter, resources, stats, defense profile, combo routes, ultimates, transformation metadata and visual naming conventions.
- `src/characters/fighter-roster.test.ts`: roster integrity tests.

## Runtime contract
The data module has no Three.js imports and no gameplay side effects. The 60 Hz combat loop should consume `FIGHTERS` and interpret frames as startup / active / recovery. Input adapters should normalize keyboard, Android touch and PlayStation controls into square / triangle / circle / cross before move lookup.

The move slots are ordered: 3 grounded lights, 3 grounded heavies, 2 aerials, 2 running attacks, 2 get-up/ground actions, 4 specials. Ultimate cinematic metadata is held separately. Every move ID is stable and namespaced by fighter ID.

## Balance conventions
- Stats except HP are 1–10.
- HP is a direct match health pool.
- Resource gauges are normalized to 0–100; each fighter defines its own resource name and gain mechanic.
- Frame data uses 60 FPS.
- Ultimate damage is stored separately and must be scaled by the engine's combo-scaling rules.
- Guard and counter properties are explicit; the engine must implement actual hitbox, hurtbox, invulnerability and cancel-window behavior.

## Important integration notes
1. The 44 authored definitions are adapted into the live FighterConfig registry. The legacy 44-entry roster is retained for compatibility; overlapping IDs use authored combat data while preserving legacy transformations when no new form is specified.
2. The eight legacy original IDs remain registered and are not arbitrarily reassigned to unrelated authored fighters. Save validation and character selection consume the expanded 67-ID registry; legacy save data remains valid.
3. Existing README describes keyboard controls J/K/U/I/L in addition to the four-button PlayStation mapping. Preserve that adapter and map it to the same normalized actions; do not remove platform-specific convenience inputs.
4. Sprite and VFX keys in the roster are naming contracts, not claims that corresponding assets already exist. Generate or map the referenced animations in the asset manifest before shipping.
5. Licensed-character data is a fan-game prototype specification. Distribution requires review of relevant IP/licensing permissions.

## Validation
Run `npm ci`, `npm run lint`, `npm test`, and `npm run build` in CI. A GitHub connector commit does not execute the repository's local toolchain, so CI must be checked before treating this branch as production-ready.


## Runtime state layer

`src/characters/RosterCombatRuntime.ts` provides a deterministic, renderer-independent
60 Hz state layer for the expanded roster. It enforces move existence, resource costs,
single-move occupancy, per-move cooldowns, passive resource regeneration, hit/guard
resource gains, and timed transformation expiry. It is covered by
`RosterCombatRuntime.test.ts`.

This runtime remains a standalone reference state layer and is not the source of truth for the legacy CombatEngine actor state. The engine's existing energy/ultimate gauges, attack state, collision and transformation code continue to run the match. The adapter maps the authored resource profile (initial value, passive regeneration, confirmed-hit gain, guarded-hit gain) onto the live energy gauge. The combat engine now executes four defensive interactions: backward dash invulnerability, a tap-parry window (and the existing early-guard parry), anti-air bonus damage on grounded heavy/launcher interceptions, and timed throw-tech input during an incoming throw. Fighter defense text remains authored metadata; bespoke per-character defensive timings and animations are still a balancing/visual pass.


## Playable roster adapter and special variants

The authored 44 definitions are now registered through `fighter-adapter.ts` into the
existing `FighterConfig` contract used by character select, sprite generation, AI,
tournament, save validation and `CombatEngine.startMatch`. The legacy roster remains
available for compatibility; IDs shared by both lists are updated from the authored
definition while retaining a legacy transformation when the new definition has none.
The registry currently contains 67 unique playable IDs.

Each authored fighter's four special moves are mapped into four `specialVariants`.
The command profile emits four distinct sequences and `CombatEngine` selects the
matching frame-data variant and per-move resource cost when the sequence resolves.
Command prefixes are buffered so the first button in a sequence does not accidentally
fire a normal attack. The standard Special button continues to use the default first
variant. Authored ultimate damage and timing are mapped from the separate ultimate
specification rather than the zero-damage move placeholder. The renderer still uses the legacy
procedural sprite pipeline: authored animation/VFX identifiers are metadata, not
finished character-specific animation assets. The two authored running attacks and two
get-up/ground attacks are now mapped into dedicated runtime attack routes: while running,
light/heavy selects run slot 1/2; during the get-up window, light/heavy selects ground
slot 1/2. These routes use their own frame data and hitbox resolution rather than falling
back to the generic light/heavy attacks.


## Live engine behavior and test coverage

- The live energy gauge now uses each authored fighter's initial resource, passive
  regeneration, confirmed-hit gain, guarded-hit gain and per-special costs.
- Guard chip damage uses the authored guard-reduction percentage. Existing legacy
  fighters retain their previous chip-damage ratio.
- Four authored special command sequences are tested at the command resolver level;
  the engine's special-variant selector and resource deduction are covered by match
  tests. Authored ultimate damage/frame data is also validated.
- The HUD displays each fighter's resource name, normalized value, mechanic tooltip, charge/mark stack count and an explicit overheat state. Resource bars use distinct visual treatments for each mechanic family.


## Executable defensive mechanics

- **Dodge:** double-tap a direction to dash; a dash away from the opponent grants a short invulnerability window and stronger backward displacement.
- **Parry:** tap Guard just before contact to open an eight-frame parry window. Holding Guard still supports the existing early-guard parry and normal block behavior.
- **Anti-air:** grounded heavy attacks, running heavy attacks and launcher moves deal a 20% damage bonus when they intercept an airborne opponent and show an anti-air confirmation.
- **Throw escape:** tap Throw during an incoming throw's startup/active window at close range to tech it, cancel the throw and create a brief reset for both fighters.

The new defensive interactions are covered by combat-engine tests. Per-fighter defense-profile values are still descriptive tuning inputs; character-specific frame windows, bespoke defensive animations and matchup balancing remain future work.


## Fighter-specific resource mechanics

The resource profile now selects one of eight executable mechanic families, assigned across all 44 authored fighters:

- **Resonance:** standard meter accumulation and spending.
- **Heat / reactor:** attacks and special moves add heat; the gauge cools passively, and reaching the authored threshold locks special actions until the release threshold is reached.
- **Marks / seals:** confirmed hits, blocks and damage interactions build stacks; special actions consume a stack and receive a reduced resource cost.
- **Charges:** the meter exposes discrete charge thresholds in the HUD for charge-based move planning.
- **Stamina:** normal attacks spend stamina; neutral time restores it.
- **Rage:** taking damage and landing attacks build latent power and visible stacks.
- **Concentration:** attacks spend focus while passive recovery is applied outside active move states.
- **Solar:** the meter rises faster over time and grants a reduced special cost near its peak.

Training no longer pins every fighter's resource at 100; the unlimited meter behavior remains for the standard resonance profile so custom mechanics can be tested. Combat-engine tests cover heat lockout/cooling, mark consumption/cost reduction, stamina spend/recovery, rage gains and solar progression/HUD state. These values are baseline tuning and still require playtesting.


## HUD de ressource personnalisé (étape 3)

Le HUD de combat adapte maintenant le libellé, le sous-état et le traitement visuel à
la famille de ressource du combattant : résonance, chaleur, marques, charges,
endurance, rage, solaire ou concentration. La ligne secondaire expose les informations
utiles en combat (compteurs de sceaux/charges/paliers, pourcentage, surchauffe et
bonus solaire prêt). Les états de surchauffe et de bonus solaire sont explicitement
signalés, avec prise en charge de la préférence de réduction des animations. Les
libellés et états restent accessibles via les attributs ARIA et les infobulles.

## Étape 4 — intégration visuelle réutilisant les ressources existantes

Aucune nouvelle ressource graphique ou sonore n'est créée dans cette étape. Le rendu
continue d'utiliser les spritesheets Chibi procédurales déjà générées par
`SpritesheetBank`, les 19 états d'animation, les palettes et emblèmes des combattants,
ainsi que les pools partagés de `VFXSystem` et les effets audio existants.

Les attaques conservent leur synchronisation animation/frame-data à 60 Hz. Les effets
existants sont déclenchés selon les propriétés de mouvement (slash, projectile, beam,
zone, téléportation et ultime) et les couleurs de la palette du combattant. Les
transformations utilisent leur teinte d'aura, avec particules périodiques. À expiration,
la teinte du sprite est maintenant réinitialisée et un effet de sortie réutilise les
pools de shockwaves et de particules, sans allouer de nouvel asset.

### Vérification et limites

- Un test de régression couvre le cycle visuel d'une transformation : activation,
  expiration, remise à zéro de la teinte et effet de sortie.
- Les suites existantes couvrent déjà frame data, attaques au sol/en course, variantes
  spéciales, ultimes, projectiles, collisions, garde/parade, projections, ressources
  et états de combat.
- Les ressources propres à chaque personnage restent une amélioration ultérieure :
  cette étape ne prétend pas fournir des animations dessinées individuellement.
- L'équilibrage final des 44 combattants nécessite encore des sessions de jeu et des
  mesures de matchup ; les tests automatisés vérifient la cohérence technique, pas
  l'équilibre compétitif.

