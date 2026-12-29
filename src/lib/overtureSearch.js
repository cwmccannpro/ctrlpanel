import { PMTiles } from 'pmtiles';
import { VectorTile } from '@mapbox/vector-tile';
import Pbf from 'pbf';
import { placeRecord, searchTiles } from './prospects.js';

export async function searchOverture(query, progress) {
  const tiles = searchTiles(query.lat,query.lon,query.radius);
  const catalog = await fetch('https://stac.overturemaps.org/catalog.json');
  if (!catalog.ok) throw new Error('The Overture release catalog is unavailable.');
  const { latest: release } = await catalog.json();
  if (!/^\d{4}-\d{2}-\d{2}\.\d+$/.test(release)) throw new Error('Unrecognized Overture release.');
  const archive = new PMTiles('https://tiles.overturemaps.org/'+release+'/places.pmtiles');
  const seen = new Set();
  for (let first=0;first<tiles.length;first+=3) {
    const batch = tiles.slice(first,first+3);
    const data = await Promise.all(batch.map(t=>archive.getZxy(14,t.x,t.y)));
    const matches = [];
    data.forEach((tile,i) => {
      if (!tile || seen.size >= 1500) return;
      const layer = new VectorTile(new Pbf(new Uint8Array(tile.data))).layers.place;
      if (!layer) return;
      for (let n=0;n<layer.length;n++) {
        const f = layer.feature(n);
        if (seen.has(f.properties.id)) continue;
        const record = placeRecord(f.properties,f.toGeoJSON(batch[i].x,batch[i].y,14).geometry.coordinates,{...query,release});
        if (!record) continue;
        seen.add(record.id); matches.push(record);
        if (seen.size >= 1500) break;
      }
    });
    const limited = seen.size>=1500;
    progress({matches,checked:Math.min(first+3,tiles.length),total:tiles.length,limited,release});
    if (limited) break;
  }
}
