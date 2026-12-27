import { MapId } from '../../shared/types/lobby';
import { MAP_DEFS, MapDefinition } from './mapDefs';

const mapConfigCache = new Map<MapId, MapDefinition>();

/**
 * On-demand map configuration registry (Addressables-style boundary).
 * Keeps map lookup isolated from UI/lobby code so only the active map is initialized.
 */
export function getActiveMapDefinition(mapId: MapId): MapDefinition {
  const cached = mapConfigCache.get(mapId);
  if (cached) return cached;
  const def = MAP_DEFS[mapId] ?? MAP_DEFS.battle_island;
  mapConfigCache.set(mapId, def);
  return def;
}

export function clearUnusedMapCache(keepMapId: MapId): void {
  for (const key of mapConfigCache.keys()) {
    if (key !== keepMapId) {
      mapConfigCache.delete(key);
    }
  }
}
