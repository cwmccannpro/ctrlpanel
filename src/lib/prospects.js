const rad = Math.PI / 180;
const extent = 2 ** 14;
const earthMiles = 3958.7613;
export const normalize = v => String(v ?? '').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim();
const phoneKey = value => String(value || '').replace(/\D/g,'');
export function distanceMiles(lat,lon,y,x) {
  const a = Math.sin((y-lat)*rad/2)**2 + Math.cos(lat*rad)*Math.cos(y*rad)*Math.sin((x-lon)*rad/2)**2;
  return earthMiles*2*Math.asin(Math.min(1,Math.sqrt(a)));
}
const tileX = lon => Math.floor((lon+180)/360*extent);
const tileY = lat => Math.max(0,Math.min(extent-1,Math.floor((1-Math.asinh(Math.tan(lat*rad))/Math.PI)*extent/2)));
export function searchTiles(lat,lon,radius) {
  if (![lat,lon,radius].every(Number.isFinite) || Math.abs(lat)>85 || Math.abs(lon)>180 || radius<=0 || radius>25) throw new Error('Choose a location and a radius of up to 25 miles.');
  const dy = radius / earthMiles / rad;
  const dx = Math.asin(Math.sin(dy*rad)/Math.cos(lat*rad))/rad;
  const tiles = [];
  for(let x=tileX(lon-dx);x<=tileX(lon+dx);x++) for(let y=tileY(lat+dy);y<=tileY(lat-dy);y++)
    tiles.push({x:(x+extent)%extent,y,order:(x-tileX(lon))**2+(y-tileY(lat))**2});
  return tiles.sort((a,b)=>a.order-b.order);
}
export function placeFilter(contacts = []) {
  const ids = new Set(contacts.map(c=>c.place_id).filter(Boolean));
  const names = new Set(contacts.map(c=>normalize(c.name)).filter(Boolean));
  const phones = new Set(contacts.map(c=>phoneKey(c.phone)).filter(Boolean));
  const emails = new Set(contacts.map(c=>normalize(c.email)).filter(Boolean));
  return p => !ids.has(p.id) && !names.has(normalize(p.name)) && !phones.has(phoneKey(p.phone)) && !emails.has(normalize(p.email));
}
const parsed = (value,fallback) => { try { return JSON.parse(value) ?? fallback; } catch { return fallback; } };
export function placeRecord(props,coords,query) {
  const taxonomy = parsed(props.taxonomy,{});
  const category = (taxonomy.primary || props.basic_category || '').replaceAll('_',' ');
  const name = props['@name'] || parsed(props.names,{}).primary;
  if (!name || !props.id || String(props.operating_status || '').toLowerCase().includes('closed')) return null;
  const words = normalize(query.keyword).split(/\s+/).filter(Boolean);
  const haystack = normalize([name,category,props.taxonomy].join(' ').replaceAll('_',' '));
  if (!words.every(w => haystack.includes(w.length > 3 ? w.replace(/s$/,'') : w))) return null;
  const distance = distanceMiles(query.lat,query.lon,coords[1],coords[0]);
  if (distance>query.radius) return null;
  const address = parsed(props.addresses,[])[0] || {};
  let website = '';
  try {const url = new URL(parsed(props.websites,[])[0]);if (['http:','https:'].includes(url.protocol) && !url.username && !url.password) website=url.href;} catch { /* No public site. */ }
  const sources = parsed(props.sources,[]).map(s=>[s.dataset,s.license].filter(Boolean).join(' '));
  return {id:props.id,name,category,website,distance,release:query.release,sources:[...new Set(sources)].join(', '),
    email:parsed(props.emails,[])[0] || '',phone:parsed(props.phones,[])[0] || '',
    address:[address.freeform,address.locality,address.region,address.postcode,address.country].filter(Boolean).join(', ')};
}
export function prospectCsv(rows) {
  const fields=['name','category','address','phone','website','email','contact_name','position','email_status','verified_at','contact_sources','distance','id','release','sources'];
  const cell=v=>{let s=String(v??'');if (/^[\s]*[=+@-]/.test(s)) s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
  return [fields.join(','),...rows.map(row=>{
    const enriched=prospectContact(row);
    return fields.map(k=>cell(enriched[k])).join(',');
  })].join('\r\n');
}

export function prospectContact(place) {
  const person=place.directory?.contacts?.find(c=>c.email===place.email);
  if(!person) return place;
  return {...place,contact_name:person.name,position:person.position,email_status:person.verification,
    verified_at:person.verifiedAt,contact_sources:person.sources.join(' ')};
}
