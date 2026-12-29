import useSectionSettings from '../lib/useSectionSettings.js';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../components/AuthProvider.jsx';
import { useToast } from '../components/Toaster.jsx';
import EmployeeEditor from '../components/employees/EmployeeEditor.jsx';
import { employeeProfiles, EMPLOYEE_PROVIDERS } from '../lib/employees.js';
import '../styles/employees.css';

export default function Employee() {
  const { id } = useParams();
  const { settings, updateUiPreferences } = useAuth();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  useSectionSettings('employees', setEditing);
  const employee = employeeProfiles(settings?.ui_preferences?.employees).find(item => item.id === id);
  const close = () => setEditing(false);
  if (!settings) return <div className="employee-page" role="status">Loading employee…</div>;
  if (!employee) return <div className="employee-page"><h1>Employee unavailable</h1><p>This employee may have been removed. Use the + in the sidebar to create one.</p><Link className="btn btn--ghost" to="/dashboard">Back to dashboard</Link></div>;
  async function remove() {
    if (!window.confirm(`Remove ${employee.name}?`)) return;
    setRemoving(true);
    try {
      await updateUiPreferences('employees', { [id]: null });
      close();
      toast({ message: `${employee.name} removed`, action: { label: 'Undo', onClick: () => updateUiPreferences('employees', { [id]: employee }).catch(() => toast({ tone: 'error', message: 'Could not restore the employee.' })) } });
    } catch { toast({ tone: 'error', message: 'Could not remove the employee.' }); }
    finally { setRemoving(false); }
  }
  return <div className="employee-page">
    <header className="employee-header">
      <span className="employee-avatar" style={{ '--employee-color': employee.color }} aria-hidden="true">{employee.name.slice(0, 1).toUpperCase()}</span>
      <div className="employee-heading"><div className="employee-eyebrow">Employee · {EMPLOYEE_PROVIDERS[employee.provider]}</div><h1>{employee.name}</h1>{employee.role && <p>{employee.role}</p>}</div>
    </header>
    <section className="employee-connection" aria-label="Connection status"><i className="ti ti-plug-connected" aria-hidden="true" /><div><strong>Not connected</strong><p>This profile is saved. Connecting your {EMPLOYEE_PROVIDERS[employee.provider]} subscription and running tasks will be available once the desktop runner is integrated.</p></div></section>
    <section className="employee-instructions"><h2>Instructions</h2><p>{employee.instructions || 'Add instructions to describe what this employee should help you with.'}</p></section>
    {editing && <EmployeeEditor key={id} employee={employee} onRemove={remove} removing={removing} onClose={close} onSave={async profile => { await updateUiPreferences('employees', { [id]: profile }); close(); }} />}
  </div>;
}
