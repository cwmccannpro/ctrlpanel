/** "Pat Moss <pat@example.com>" → { name, reach }. A phone number or handle is kept as the way to reach them. */
export function senderParts(sender = '') {
  const text = String(sender).trim();
  const match = text.match(/^"?([^"<]*)"?\s*<([^<>\s]+@[^<>\s]+)>$/);
  if (match) return { name: match[1].trim() || match[2], reach: match[2] };
  return { name: text, reach: /^\S+@\S+$/.test(text) || /^\+?[\d\s().-]{7,}$/.test(text) ? text : '' };
}
