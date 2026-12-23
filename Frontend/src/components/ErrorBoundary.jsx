import { Component } from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';
import BrandMark from './BrandMark';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, prevResetKey: props.resetKey };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  static getDerivedStateFromProps(props, state) {
    if (props.resetKey !== state.prevResetKey) {
      return { hasError: false, prevResetKey: props.resetKey };
    }
    return null;
  }

  componentDidCatch(error, errorInfo) {
    console.error('Unhandled application render error:', error, errorInfo);
  }

  handleRetry = () => {
    this.setState({ hasError: false });
    if (typeof this.props.onReset === 'function') {
      this.props.onReset();
    }
  };

  handleReload = () => {
    if (typeof this.props.onReload === 'function') {
      this.props.onReload();
      return;
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main className="error-boundary-screen" role="alert">
        <div className="error-boundary-brand">
          <BrandMark />
        </div>
        <section className="error-boundary-card">
          <div className="error-boundary-icon" aria-hidden="true">
            <AlertTriangle size={22} />
          </div>
          <span className="eyebrow">UNEXPECTED ERROR</span>
          <h1>Something went wrong</h1>
          <p>
            An unexpected display error interrupted this screen. Your data is safe—try recovering
            the view or reload the page to continue.
          </p>
          <div className="error-boundary-actions">
            <button type="button" className="button button-primary modal-emerald-submit" onClick={this.handleReload}>
              <RotateCw size={15} aria-hidden="true" /> Reload page
            </button>
            <button type="button" className="button button-secondary" onClick={this.handleRetry}>
              Try again
            </button>
          </div>
        </section>
      </main>
    );
  }
}
