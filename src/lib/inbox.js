import { authApi } from './api.js';

export const inboxApi = {
  status: () => authApi.get('/inbox/status'),
  messages: account => authApi.get(`/inbox/messages?account=${encodeURIComponent(account)}`),
  detail: (account, id, signal) => authApi.get(`/inbox/message?account=${encodeURIComponent(account)}&id=${encodeURIComponent(id)}`, { signal }),
  connect: (provider, account) => authApi.post(`/inbox/${provider}/connect`, account ? { account } : {}),
  connectPhone: details => authApi.post('/inbox/twilio/connect', details),
  disconnect: id => authApi.post('/inbox/disconnect', { id }),
};
export const messageKey = message => `${message.account_id}:${message.id}`;
export function filterInbox(messages, { account = 'all', unread = false, search = '' } = {}) {
  const query = search.trim().toLowerCase();
  return messages.filter(m => (account === 'all' || m.account_id === account) && (!unread || m.unread) &&
    (!query || [m.sender, m.subject, m.preview, m.address, m.channel].some(value => String(value || '').toLowerCase().includes(query))))
    .sort((a, b) => new Date(b.date) - new Date(a.date));
}
