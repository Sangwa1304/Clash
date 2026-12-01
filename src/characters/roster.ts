import { CoreFighterId, FighterConfig, FighterId } from '../core/types';
import { CharacterRegistry } from './registry';
import { FIGHTERS as AUTHORED_FIGHTERS } from './fighter-roster';
import { adaptFighterDefinition } from './fighter-adapter';
import { DRAGON_BALL_FIGHTERS } from './sheets/dragonBall';
import { MY_HERO_FIGHTERS } from './sheets/myHero';
import { NARUTO_FIGHTERS } from './sheets/naruto';
import { ONE_PIECE_FIGHTERS } from './sheets/onePiece';
import { ORIGINAL_FIGHTERS } from './sheets/originals';
import { OTHER_UNIVERSE_FIGHTERS } from './sheets/otherUniverses';

export const CORE_FIGHTER_IDS: CoreFighterId[] = [
  'kaito',
  'ryuzen',
  'akuma',
  'hikari',
  'kaze',
  'yuki',
  'tekko',
  'shiori',
];

export const characterRegistry = new CharacterRegistry();
characterRegistry.registerMany([
  ...ORIGINAL_FIGHTERS,
  ...NARUTO_FIGHTERS,
  ...ONE_PIECE_FIGHTERS,
  ...DRAGON_BALL_FIGHTERS,
  ...MY_HERO_FIGHTERS,
  ...OTHER_UNIVERSE_FIGHTERS,
]);

const legacyTemplates = characterRegistry.getAll().slice();
characterRegistry.registerMany(
  AUTHORED_FIGHTERS
    .filter((fighter) => !characterRegistry.has(fighter.id))
    .map((fighter) => adaptFighterDefinition(fighter, legacyTemplates))
);

/** Full playable registry: legacy compatibility roster plus the authored 44-fighter expansion. */
export const FIGHTERS: FighterConfig[] = characterRegistry.getAll();
export const AUTHORED_FIGHTER_COUNT = AUTHORED_FIGHTERS.length;

export function getFighterById(id: FighterId): FighterConfig {
  return characterRegistry.getById(id);
}

export function findFighterById(id: FighterId): FighterConfig | undefined {
  return characterRegistry.findById(id);
}

export function getFighterCount(): number {
  return characterRegistry.count();
}
