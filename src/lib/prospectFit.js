export function prospectFit(place,criteria={}) {
  const checks=[];
  if(criteria.site==='present') checks.push([Boolean(place.website),'Listed website']);
  if(criteria.site==='missing') checks.push([!place.website,'No website in listing']);
  if(criteria.phone) checks.push([Boolean(place.phone),'Listed phone']);
  if(criteria.email) checks.push([Boolean(place.email),'Listed email']);
  if(criteria.researched) checks.push([Boolean(place.research?.evidence?.length),'Website evidence']);
  if(!checks.length)return {score:null,reasons:[]};
  const reasons=checks.filter(([pass])=>pass).map(([,name])=>name);
  return {score:Math.round(reasons.length/checks.length*100),reasons};
}
