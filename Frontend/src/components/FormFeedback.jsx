import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

const icons = { error: AlertCircle, success: CheckCircle2, info: Info };

export default function FormFeedback({ type = 'error', children, className = '' }) {
  if (!children) return null;
  const Icon = icons[type] || icons.info;
  return (
    <div className={`feedback feedback-${type} ${className}`} role={type === 'error' ? 'alert' : 'status'}>
      <Icon size={17} aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}
