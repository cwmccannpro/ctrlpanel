import { createContext, useContext, useMemo, useState } from 'react';
import { useBusinessData } from '../../lib/businessStore.js';
import { tabsOf } from '../../lib/businessTabs.js';
import BusinessContact from './BusinessContact.jsx';
import BusinessTabsEditor from './BusinessTabsEditor.jsx';

const BusinessContext = createContext(null);
// Last known tabs per project, so stepping between businesses doesn't blank the tab strip.
const knownTabs = new Map();

/**
 * One load of a business's rows for the whole project page: its sections (pipeline,
 * contacts, reviews…) and its dashboard widgets share it, and any of them can open a
 * contact, which shows over whatever section is open.
 */
export function BusinessScope({ project, children }) {
  const data = useBusinessData({ projectId: project.id });
  const [contactId, setContactId] = useState(null);
  const [editingTabs, setEditingTabs] = useState(false);
  const { business } = data;
  const tabs = useMemo(() => {
    if (business) knownTabs.set(project.id, tabsOf(business));
    return knownTabs.get(project.id) || null;
  }, [business, project.id]);
  const value = useMemo(() => ({ data, project, tabs, openContact: setContactId, editTabs: () => setEditingTabs(true) }), [data, project, tabs]);
  const contact = contactId && data.contacts.find((c) => c.id === contactId);
  return (
    <BusinessContext.Provider value={value}>
      {children}
      {contact && data.business && (
        <BusinessContact business={data.business} project={project} data={data} contact={contact}
          onOpenContact={setContactId} onClose={() => setContactId(null)} />
      )}
      {editingTabs && business && <BusinessTabsEditor business={business} project={project} onClose={() => setEditingTabs(false)} />}
    </BusinessContext.Provider>
  );
}

/** The project's business data, or null outside a BusinessScope. */
export const useBusinessScope = () => useContext(BusinessContext);
