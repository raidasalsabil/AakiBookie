import { state } from './state.js';
import { expandCircle } from './engine.js';

export async function loadLevels() {
  const res = await fetch('data/levels.json');
  if (!res.ok) throw new Error('Could not load levels');
  const data = await res.json();
  state.levels = data.levels.map((l) => ({
    ...l,
    points: l.points ?? (l.circle ? expandCircle(l.circle) : []),
  }));
  return state.levels;
}
