import BrandMark from './BrandMark';

export default function WorkspaceLoader({ message = 'Preparing your workspace…' }) {
  return (
    <main className="workspace-loader" role="status" aria-live="polite" aria-label={message}>
      <div className="workspace-loader-inner">
        <div className="workspace-loader-brand">
          <BrandMark />
        </div>
        <div className="workspace-loader-track" aria-hidden="true">
          <span className="workspace-loader-bar" />
        </div>
        <p className="workspace-loader-text">{message}</p>
      </div>
    </main>
  );
}
