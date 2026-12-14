function windowReading(label, used, resetsAt) {
  if (!label || !Number.isFinite(used) || used < 0 || used > 100) return [];
  const resetAt = Number.isSafeInteger(resetsAt) && resetsAt > 0 && resetsAt <= 8.64e12 ? resetsAt * 1000 : null;
  return [{ label, used, resetAt }];
}

function codexWindowLabel(minutes) {
  if (!Number.isInteger(minutes) || minutes < 1) return null;
  if (minutes % 1440 === 0) return `${minutes / 1440}d`;
  if (minutes % 60 === 0) return `${minutes / 60}h`;
  return `${minutes}m`;
}

export function codexWindows(result) {
  const limits = result?.rateLimitsByLimitId?.codex ?? result?.rateLimits;
  return [limits?.primary, limits?.secondary].flatMap(window => windowReading(
    codexWindowLabel(window?.windowDurationMins), window?.usedPercent, window?.resetsAt,
  ));
}

export function claudeWindows(statusLine) {
  const limits = statusLine?.rate_limits;
  return [
    ...windowReading('5h', limits?.five_hour?.used_percentage, limits?.five_hour?.resets_at),
    ...windowReading('7d', limits?.seven_day?.used_percentage, limits?.seven_day?.resets_at),
  ];
}

function isoWindow(label, window) {
  const used = window?.utilization;
  if (!Number.isFinite(used) || used < 0 || used > 100) return [];
  const resetAt = typeof window.resets_at === 'string' ? Date.parse(window.resets_at) : NaN;
  return [{ label, used, resetAt: Number.isSafeInteger(resetAt) && resetAt > 0 ? resetAt : null }];
}

export function claudeApiWindows(usage) {
  return [...isoWindow('5h', usage?.five_hour), ...isoWindow('7d', usage?.seven_day)];
}
