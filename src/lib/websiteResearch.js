export function publicWebsite(raw) {
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    if (!['http:','https:'].includes(url.protocol) || url.username || url.password || url.port ||
      !/^[a-z\d.-]+\.[a-z]{2,}$/.test(host) || /\.(local|localhost|internal|test|example|invalid)$/.test(host)) return '';
    url.hash='';url.search='';
    return url.href;
  } catch { return ''; }
}

export function businessEvidence(text, website) {
  const source = publicWebsite(website);
  const body = String(text).split(/Markdown Content:\s*/i).at(-1);
  const title = String(text).match(/^Title: (.+)$/m)?.[1]?.trim() || '';
  if (!source || !body.trim() || /^(access denied|just a moment|forbidden|page not found|404|error \d+)/i.test(title))
    throw new Error('The website could not be checked. Review it in your browser.');
  const domain = new URL(source).hostname.replace(/^www\./,'').toLowerCase();
  const emails = [...new Set((body.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [])
    .map(s=>s.toLowerCase()).filter(s=>s.split('@')[1] === domain))].slice(0,5);
  const lines = body.split(/\r?\n/).map(s=>s.trim().replace(/^#+\s*/,'')).filter(s =>
    s.length>=18 && s.length<=220 && !/[\[\]<>]|https?:|cookie|privacy policy|all rights reserved/i.test(s));
  return {source,title,evidence:lines.slice(0,3),emails,checked:new Date().toISOString()};
}

export async function readBusinessSite(website) {
  const source=publicWebsite(website);
  if(!source) throw new Error('Choose a public business website.');
  const response=await fetch('https://r.jina.ai/'+source,{credentials:'omit',referrerPolicy:'no-referrer',
    signal:AbortSignal.timeout(30000)});
  if(!response.ok) throw new Error(response.status===429 ? 'Website checks are busy. Try again shortly.' : 'The website could not be read.');
  const reader=response.body.getReader();
  let size=0,text='';
  const decoder=new TextDecoder();
  try {
    while(size<300000) {
      const {value,done}=await reader.read();
      if(done) break;
      const slice=value.subarray(0,300000-size);size+=slice.length;text+=decoder.decode(slice,{stream:true});
    }
    return businessEvidence(text+decoder.decode(),source);
  } finally {await reader.cancel();}
}

export function outreachDraft(name,offer,evidence) {
  if (!offer.trim() || !evidence?.trim()) return '';
  const words = (value,limit)=>value.trim().split(/\s+/).slice(0,limit).join(' ');
  return 'Hi '+words(name,8)+' team,\n\nI saw this on your website: “'+words(evidence,24)+'”.\n\n'+
    words(offer,55)+'\n\nWould a short call next week be useful?';
}
