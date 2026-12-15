// Registry tema. Urutan sesuai CONTRACT.md. Default: player-card.
import playerCard from './playerCard.js';
import float3d from './float3d.js';
import glass from './glass.js';
import wordPop from './wordPop.js';
import neon from './neon.js';
import subtitle from './subtitle.js';
import wall from './wall.js';

export const THEMES = [playerCard, float3d, glass, wordPop, neon, subtitle, wall];

export function getTheme(id) {
  return THEMES.find((t) => t.id === id) || playerCard;
}
