import { useAuth } from '../AuthProvider.jsx';
import { useWorkspace } from '../WorkspaceProvider.jsx';
import TabsEditor from './TabsEditor.jsx';
import { TAB_TYPES, isLinkTab, tabsOf } from '../../lib/businessTabs.js';
import { saveBusinessTabs } from '../../lib/businessStore.js';

/** The tabs one business shows. */
export default function BusinessTabsEditor({ business, project, onClose }) {
  const { updateUiPreferences } = useAuth();
  const { todoBoards } = useWorkspace();
  return <TabsEditor project={project} types={TAB_TYPES} initial={() => tabsOf(business)} emptyText="No tabs. Only Dashboard and Business setup will show. Automations that are on keep running."
    defaultLabel="Start new businesses with these tabs" defaultSaved="Saved. New businesses start with these tabs." onClose={onClose}
    onSave={async (tabs, asDefault) => {
      await saveBusinessTabs(business, project, tabs, { boards: todoBoards.rows });
      if (asDefault) await updateUiPreferences('businesses', { tabs: tabs.filter((tab) => !isLinkTab(tab)) });
    }} />;
}
