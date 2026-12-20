import { PanelLeft } from 'lucide-react';
import { useWorkspaceShell } from '../layouts/DashboardLayout';

export default function WorkspaceBreadcrumb({ root = 'Workspace', current, showDivider = false }) {
  const shell = useWorkspaceShell();
  const sidebarCollapsed = shell?.sidebarCollapsed ?? false;
  const toggleDesktopSidebar = shell?.toggleDesktopSidebar;

  return (
    <div className="breadcrumb-row">
      {typeof toggleDesktopSidebar === 'function' && (
        <>
          <button
            className="breadcrumb-sidebar-toggle"
            type="button"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!sidebarCollapsed}
            aria-controls="workspace-sidebar"
            title="Toggle sidebar (Ctrl+B)"
            onClick={toggleDesktopSidebar}
          >
            <PanelLeft size={16} strokeWidth={1.85} aria-hidden="true" />
          </button>
          {showDivider && <span className="breadcrumb-divider" aria-hidden="true" />}
        </>
      )}
      <nav className="breadcrumb" aria-label="Breadcrumb">
        {root} <span>/</span> {current}
      </nav>
    </div>
  );
}
