import { createContext, useContext, useMemo, useState } from 'react';
import { useBusinessData } from '../../lib/businessStore.js';
import BusinessContact from './BusinessContact.jsx';

const BusinessContext = createContext(null);

/**
 * One load of a business's rows for the whole project page: its sections (pipeline,
 * contacts, reviews…) and its dashboard widgets share it, and any of them can open a
 * contact, which shows over whatever section is open.
 */
export function BusinessScope({ project, children }) {
  const data = useBusinessData({ projectId: project.id });
  const [contactId, setContactId] = useState(null);
  const value = useMemo(() => ({ data, project, openContact: setContactId }), [data, project]);
  const contact = contactId && data.contacts.find((c) => c.id === contactId);
  return (
    <BusinessContext.Provider value={value}>
      {children}
      {contact && data.business && (
        <BusinessContact business={data.business} project={project} data={data} contact={contact}
          onOpenContact={setContactId} onClose={() => setContactId(null)} />
      )}
    </BusinessContext.Provider>
  );
}

/** The project's business data, or null outside a BusinessScope. */
export const useBusinessScope = () => useContext(BusinessContext);
