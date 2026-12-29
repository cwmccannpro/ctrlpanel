/** An account made through this sign-up, by email or on its first Google sign-in. Older accounts skip the flow. */
export function isNewAccount(user) {
  return Boolean(user?.user_metadata?.velvet_setup) || (user?.app_metadata?.provider === 'google' &&
    Math.abs(Date.parse(user.last_sign_in_at) - Date.parse(user.created_at)) < 60000);
}

/** Today waits for setup only until it has been finished once. */
export const needsSetup = (user, setup) => !setup?.finished && (isNewAccount(user) || setup?.step != null);

/** What to save when moving between steps. Reopening setup never sends a finished account back through it. */
export function setupProgress(user, saved = {}, next, last) {
  const done = next >= last;
  const reopened = Boolean(saved.finished) || (saved.step == null && !isNewAccount(user));
  return { step: done ? 0 : next, finished: done || reopened, ...(done && !reopened ? { starter: true } : {}) };
}

/** First things to do, shown until each is done or dismissed. */
export function starterCards({ setup, tasks = [], contacts = [], videos = [], businesses = [], projects = [], pages = [] }) {
  if (!setup?.starter) return [];
  const channel = projects.some((p) => p.kind === 'channel');
  const first = projects[0];
  return [
    !tasks.length && { id: 'starter:task', start: 'task', icon: 'ti-checkbox', title: 'Write down the first thing you need to do', detail: 'Type it with a day, like “Call Dave tomorrow 3pm”', label: 'Add a task' },
    businesses.length > 0 && !contacts.length && { id: 'starter:lead', start: 'lead', icon: 'ti-user-plus', title: 'Add someone you want as a customer', detail: 'They get a follow-up card here until you win or drop them', label: 'Add a lead' },
    channel && !videos.length && { id: 'starter:video', start: 'video', icon: 'ti-movie', title: 'Add your first video idea', detail: 'It starts on the Studio board, and comes back here to approve', label: 'Add an idea' },
    first && !pages.some((p) => p.project_id) && { id: 'starter:profile', start: 'profile', projectId: first.id, icon: 'ti-topology-star-3', title: 'Describe ' + first.name, detail: 'Who it is for and how it should sound. Your AI reads this before it works', label: 'Fill it in' },
  ].filter(Boolean).slice(0, 3).map((card, i) => ({ ...card, type: 'starter', priority: 24 - i }));
}
