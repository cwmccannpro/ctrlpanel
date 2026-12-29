import { dayKey, parseCapture } from './commandPalette.js';

export function ventureCapture(text, projects, now = new Date()) {
  let project;
  let input = String(text).replace(/(^|\s)#([^\s#]+)/g,(whole,space,tag) => {
    const matches = projects.filter(p => p.name?.replace(/\s+/g,'').toLowerCase() === tag.toLowerCase());
    if (matches.length !== 1 || project) return whole;
    project = matches[0];return space;
  });
  input = input.replace(/\b(today|tomorrow)\b(?!@)/i,(word,day,offset) => input[offset-1] === '@' ? word : '@'+day);
  const capture = parseCapture(input,now);
  let start;
  const time = /(?:^|\s)(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b/i.exec(capture.title);
  if (time) {
    const local = new Date((capture.due || dayKey(now))+'T00:00:00');
    local.setHours(Number(time[1])%12+(time[3].toLowerCase()==='pm'?12:0),Number(time[2] || 0));
    start = local.toISOString();
    capture.due = dayKey(local);
    capture.title = capture.title.replace(time[0],' ').replace(/\s+/g,' ').trim();
  }
  return {...capture,project,start};
}
