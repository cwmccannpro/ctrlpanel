export function channelAccountIds(project, platform) {
  const saved = project?.channel?.accounts?.[platform];
  return [...new Set((Array.isArray(saved) ? saved : [saved]).filter(id=>typeof id === 'string' && id.length))];
}
export function personalAccounts(socials,projects) {
  const own = (platform,accounts) => (accounts || []).filter(a => !projects.some(p=>channelAccountIds(p,platform).includes(a.id)));
  const result = {...socials,channels:own('youtube',socials.channels)};
  for (const platform of ['instagram','tiktok','x']) result[platform]={...socials[platform],accounts:own(platform,socials[platform]?.accounts)};
  return result;
}
