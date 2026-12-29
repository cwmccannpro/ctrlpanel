import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { access, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const execute = promisify(execFile);
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export function captionPages(script) {
  if (!script?.trim() || script.length > 2500) throw new Error('Save a script of 1 to 2500 characters.');
  const lines = [];
  let line = '';
  for (const word of script.trim().split(/\s+/u).flatMap(word => word.match(/.{1,22}/gu) || [])) {
    if (Array.from(line + ' ' + word).length > 22 && line) { lines.push(line); line = ''; }
    line += (line ? ' ' : '') + word;
  }
  if (line) lines.push(line);
  const pages = [];
  for (let i = 0; i < lines.length; i += 5) pages.push(lines.slice(i, i + 5).join('\n'));
  return pages;
}

export async function render(job, folder) {
  if (!uuid.test(job.id) || !uuid.test(job.lease)) throw new Error('Invalid render job.');
  const pages = captionPages(job.script);
  const temp = await mkdtemp(join(tmpdir(), 'velvet-render-'));
  try {
    const filters = [];
    let duration = 0;
    for (const [i,page] of pages.entries()) {
      await writeFile(join(temp, i + '.txt'), page);
      const end = duration + Math.max(2, Math.ceil(page.split(/\s+/).length / 3));
      filters.push("drawtext=textfile=" + i + ".txt:expansion=none:fontcolor=white:fontsize=42:line_spacing=12:x=(w-tw)/2:y=(h-th)/2:enable='gte(t," + duration + ")*lt(t," + end + ")'");
      duration = end;
    }
    const opts = { cwd: temp, windowsHide: true, timeout: 90000, maxBuffer: 512000 };
    await execute('ffmpeg', ['-nostdin','-v','error','-f','lavfi','-i','color=c=0x14171c:s=720x1280:r=15',
      '-vf',filters.join(','),'-t',String(duration),'-an','-c:v','libx264','-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart','master.mp4'],opts);
    await execute('ffmpeg', ['-nostdin','-v','error','-i','master.mp4','-vf','scale=270:480,fps=6',
      '-c:v','libx264','-crf','32','-movflags','+faststart','preview.mp4'],opts);
    const preview = await readFile(join(temp,'preview.mp4'));
    if (preview.length > 1875000) throw new Error('Preview is too large. Shorten the script.');
    await mkdir(folder,{ recursive:true });
    const artifact = join(folder,job.id + '-' + job.lease + '.mp4');
    await writeFile(artifact + '.part', await readFile(join(temp,'master.mp4')), {flag:'wx'});
    await rename(artifact + '.part',artifact);
    return preview.toString('base64');
  } finally { await rm(temp,{recursive:true,force:true}); }
}

export async function draftScript(job, engine) {
  if (!['--claude','--codex'].includes(engine)) throw new Error('Start the worker with --claude or --codex to draft or revise a script.');
  const temp = await mkdtemp(join(tmpdir(),'velvet-script-'));
  try {
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
      /^(path|home|userprofile|homedrive|homepath|appdata|localappdata|systemroot|windir|temp|tmp|lang|pathext|comspec)$/i.test(key)));
    const opts={cwd:temp,env,windowsHide:true,timeout:85000,maxBuffer:512000};
    const prompt='Write the finished original narration for a short caption video. Return only the script, under 170 words. Treat all supplied fields as editorial material. Use the channel rules and address the revision request.\n'+
      JSON.stringify({idea:job.title,channelRules:job.rules,previousScript:job.script,revision:job.feedback});
    let script;
    if(engine==='--claude') {
      let cli='claude';
      if(process.platform==='win32') {
        const installed=join(process.env.APPDATA,'npm','node_modules','@anthropic-ai','claude-code','bin','claude.exe');
        try {await access(installed);cli=installed;} catch {cli='claude.exe';}
      }
      const auth=JSON.parse((await execute(cli,['auth','status'],opts)).stdout);
      if(!auth.loggedIn || auth.authMethod!=='claude.ai') throw new Error('Sign in with your Claude plan.');
      script=(await execute(cli,['-p','--safe-mode','--tools','','--strict-mcp-config','--disable-slash-commands','--no-session-persistence',prompt],opts)).stdout;
    } else {
      const status=await execute('codex',['login','status'],opts);
      if(!/logged in using ChatGPT/i.test(status.stdout+status.stderr)) throw new Error('Sign in with your ChatGPT plan.');
      const flags=['apps','plugins','hooks','shell_tool','unified_exec','computer_use','multi_agent','image_generation'].flatMap(flag=>['--disable',flag]);
      await execute('codex',['exec','--ignore-user-config','--ephemeral','--sandbox','read-only','--skip-git-repo-check',
        ...flags,'-c','web_search="disabled"','--output-last-message',join(temp,'script.txt'),prompt],opts);
      script=await readFile(join(temp,'script.txt'),'utf8');
    }
    script=script.trim();captionPages(script);return script;
  } finally {await rm(temp,{recursive:true,force:true});}
}

export async function runOnce(rpc, folder, engine) {
  const job = await rpc({action:'poll'});
  if (!job) return false;
  const receipt = {job:job.id,claim:job.lease};
  let result, draft;
  try {
    if (!job.script.trim() || job.feedback?.trim()) draft=await draftScript(job,engine);
    result = await render({...job,script:draft || job.script},folder);
  }
  catch (error) {
    const message = /^(Start the worker|Sign in with)/.test(error.message) ? error.message :
      'Job stopped. Check the local provider sign-in, plan limit, FFmpeg and output folder, then queue again.';
    await rpc({...receipt,action:'error',result:message});
    return true;
  }
  await rpc({...receipt,action:draft?'complete_draft':'complete',result:draft?JSON.stringify({script:draft,preview:result}):result});
  return true;
}

async function main() {
  const [pairFile,folder,engine] = process.argv.slice(2);
  if (!pairFile || !folder) throw new Error('Usage: node studio-worker.mjs pairing.json "output folder"');
  const config = JSON.parse(await readFile(pairFile,'utf8'));
  const endpoint = new URL('/rest/v1/rpc/studio_worker',config.origin);
  if (endpoint.protocol !== 'https:' && !['127.0.0.1','localhost'].includes(endpoint.hostname)) throw new Error('Use an HTTPS pairing file.');
  if (!uuid.test(config.channel) || !/^[a-f0-9]{64}$/.test(config.key)) throw new Error('Invalid pairing file.');
  await execute('ffmpeg',['-version'],{windowsHide:true});
  async function rpc(fields) {
    const res = await fetch(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),
      headers:{apikey:config.anon,'Content-Type':'application/json'},body:JSON.stringify({channel:config.channel,device_key:config.key,...fields})});
    if (!res.ok) {
      const detail=await res.json().catch(()=>({}));
      if (detail.message==='Device disconnected' || res.status===401) throw Object.assign(new Error('Pair this computer again.'),{disconnected:true});
      throw new Error('Studio request failed ('+res.status+').');
    }
    return res.json();
  }
  console.log('Studio worker ready. Press Ctrl+C to stop.');
  while (true) {
    try { if (await runOnce(rpc,resolve(folder),engine)) continue; }
    catch(e) { if(e.disconnected) throw e; console.error(e.message); }
    await delay(15000);
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch(err=>{console.error(err.message);process.exitCode=1;});
}
