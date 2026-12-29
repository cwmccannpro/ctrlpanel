export const videoStages = ['Idea', 'Script', 'Making', 'Needs approval', 'Scheduled', 'Posted'];

export function httpsLink(value) {
  if (!value) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

export function videoChanges(draft) {
  const title = draft.title.trim();
  if (!title || title.length > 200 || !videoStages.includes(draft.stage)) throw new Error('Choose a stage and enter a title of up to 200 characters.');
  const instant = draft.scheduled_at ? new Date(draft.scheduled_at) : null;
  if (draft.stage === 'Scheduled' && !instant) throw new Error('Choose a posting time.');
  if (instant && !Number.isFinite(+instant)) throw new Error('Choose a valid posting time.');
  if (draft.stage === 'Posted' && !httpsLink(draft.post_url)) throw new Error('Add the published post link.');
  for (const link of [draft.preview_url, draft.post_url]) if (link && !httpsLink(link)) throw new Error('Use an HTTPS link.');
  return { title, stage: draft.stage, script: draft.script || '', preview_url: httpsLink(draft.preview_url) || null,
    post_url: httpsLink(draft.post_url) || null, scheduled_at: instant?.toISOString() || null };
}
