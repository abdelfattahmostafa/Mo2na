import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Keyboard, X } from 'lucide-react';

function isMacPlatform() {
  if (typeof navigator === 'undefined') return false;
  return /(Mac|iPhone|iPad|iPod)/i.test(navigator.platform || navigator.userAgent || '');
}

export default function KeyboardShortcutsDialog({
  open,
  onClose,
  showSidebarShortcut = true,
  showSearchShortcut = true
}) {
  useEffect(() => {
    if (!open) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const modKey = isMacPlatform() ? '⌘' : 'Ctrl';
  const shortcuts = [
    ...(showSidebarShortcut ? [{ label: 'Toggle sidebar', keys: [modKey, 'B'] }] : []),
    ...(showSearchShortcut ? [{ label: 'Focus table search', keys: [modKey, 'K'] }] : []),
    { label: 'Close dialog / drawer', keys: ['Esc'] }
  ];

  const modal = (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="dialog-card shortcuts-dialog" role="dialog" aria-modal="true" aria-labelledby="shortcuts-dialog-title">
        <header className="shortcuts-dialog-header">
          <div className="shortcuts-dialog-heading">
            <span className="shortcuts-dialog-icon" aria-hidden="true"><Keyboard size={17} /></span>
            <div>
              <h2 id="shortcuts-dialog-title">Keyboard shortcuts</h2>
              <p>Navigate the workspace faster without leaving the keyboard.</p>
            </div>
          </div>
          <button className="icon-button shortcuts-dialog-close" type="button" onClick={onClose} aria-label="Close keyboard shortcuts">
            <X size={17} aria-hidden="true" />
          </button>
        </header>
        <ul className="shortcuts-list">
          {shortcuts.map((shortcut) => (
            <li key={shortcut.label} className="shortcuts-row">
              <span>{shortcut.label}</span>
              <span className="shortcuts-keys">
                {shortcut.keys.map((key, index) => (
                  <span key={key} className="shortcuts-key-part">
                    {index > 0 && <span className="shortcuts-plus" aria-hidden="true">+</span>}
                    <kbd className="shortcuts-kbd">{key}</kbd>
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}
