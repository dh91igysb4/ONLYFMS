import {REGION_SPECIES_IDS,SPECIES} from '../src/games/fishing/data.ts'

// Artwork exists even when a region is disabled. Keep its models out of
// the active registry without hiding misspelled or obsolete ordinary IDs.
const active=new Set(SPECIES.map(s=>s.id))
export const enabledCatch=id=>!REGION_SPECIES_IDS.has(id)||active.has(id)
