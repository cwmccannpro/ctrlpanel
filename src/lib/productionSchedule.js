export function readProductionSchedule(input) {
  if (!Array.isArray(input?.rows)) throw new Error('Choose schedule.json from the Content Factory Publishing Agent folder.');
  return input.rows.slice(0,10000).filter(r => typeof r?.channel === 'string' && typeof r.title === 'string').map(r => ({
    id:String(r.id || r.channel+'-'+r.n).slice(0,120),channel:r.channel.slice(0,80),title:r.title.slice(0,200),
    date:/^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : '',time:String(r.time || '').slice(0,20),status:String(r.status || '').slice(0,60),
    posts:Object.fromEntries(['youtube','tiktok','instagram','x'].flatMap(platform=>{
      const p=r.posts?.[platform];if (!p) return [];
      let link='';try {const u=new URL(String(p.url || '').split(/\s/)[0]);if(u.protocol==='https:') link=u.href;}catch {}
      return [[platform,{status:String(p.status || '').slice(0,60),link}]];
    })),
  }));
}
export function channelSchedule(rows,slug,today) {
  const items=rows.filter(r=>r.channel===slug);
  const scheduled=items.filter(r=>r.date>=today && !/posted|missed|cancel/i.test(r.status)).sort((a,b)=>a.date.localeCompare(b.date));
  return {next:scheduled[0] || null,late:items.filter(r=>r.date && r.date<today && !/posted|cancel/i.test(r.status)).length,
    last:items.filter(r=>Object.values(r.posts).some(p=>p.link)).sort((a,b)=>b.date.localeCompare(a.date))[0] || null};
}
