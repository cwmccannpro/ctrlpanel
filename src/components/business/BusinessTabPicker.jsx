import { TAB_LIST, TAB_PRESETS, hasTab, isLinkTab, presetOf, toggleTab } from '../../lib/businessTabs.js';

/** Quick choice of tabs: a starting point, then switch single tabs on or off. */
export default function BusinessTabPicker({ tabs, onChange }) {
  const preset = presetOf(tabs);
  return (
    <div className="biz-tab-picker">
      <div className="segmented" role="group" aria-label="Start with">
        {TAB_PRESETS.map((option) => (
          <button key={option.id} type="button" className={preset === option.id ? 'active' : ''} aria-pressed={preset === option.id}
            onClick={() => onChange([...option.tabs.map((id) => ({ id })), ...tabs.filter(isLinkTab)])}>{option.label}</button>
        ))}
      </div>
      <div className="biz-tab-options" role="group" aria-label="Tabs">
        {TAB_LIST.map((tab) => {
          const on = hasTab(tabs, tab.id);
          return (
            <button key={tab.id} type="button" className={`biz-tab-option${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => onChange(toggleTab(tabs, tab.id))}>
              <i className={`ti ${tab.icon}`} aria-hidden="true" />
              <span><strong>{tab.label}</strong><small>{tab.blurb}</small></span>
              <i className={`ti ${on ? 'ti-check' : 'ti-plus'} biz-tab-mark`} aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
