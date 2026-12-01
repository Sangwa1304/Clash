import { CoreFighterId, FighterConfig, FighterId } from '../core/types';
import { CharacterRegistry } from './registry';
import { ORIGINAL_FIGHTERS } from './sheets/originals';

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
characterRegistry.registerMany(ORIGINAL_FIGHTERS);

export const FIGHTERS: FighterConfig[] = characterRegistry.getAll();

export function getFighterById(id: FighterId): FighterConfig {
  return characterRegistry.getById(id);
}

export function getFighterCount(): number {
  return characterRegistry.count();
}
