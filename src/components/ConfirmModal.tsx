import React from 'react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Delete',
  onCancel,
  onConfirm,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
      className="fixed inset-0 z-50 bg-surface/80 flex items-center justify-center p-gutter-lg"
    >
      <div className="bg-surface-card border border-outline rounded-xl max-w-md w-full p-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <h3 id="confirm-title" className="font-headline text-headline-md text-on-surface">
            {title}
          </h3>
          <p className="font-body text-body-md text-on-surface-muted">{description}</p>
        </div>
        <div className="flex items-center justify-end gap-gutter-sm">
          <button
            type="button"
            onClick={onCancel}
            className="px-gutter-lg py-gutter-sm rounded bg-surface-elevated border border-outline text-on-surface font-label text-label-lg hover:border-primary-accent cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-gutter-lg py-gutter-sm rounded bg-error text-on-error font-label text-label-lg hover:opacity-90 cursor-pointer"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
