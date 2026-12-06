import { useEffect } from 'react'

export default function ConfirmDialog({
  title,
  children,
  confirmLabel = 'Konfirmasi',
  busyLabel = 'Memproses...',
  submitting,
  cancelRef,
  onCancel,
  onConfirm,
}) {
  useEffect(() => {
    cancelRef.current?.focus()

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !submitting) {
        onCancel()
      }
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [cancelRef, onCancel, submitting])

  return (
    <dialog className="confirm-dialog" open aria-modal="true" aria-labelledby="confirm-dialog-title">
      <div className="confirm-dialog-card">
        <h2 id="confirm-dialog-title">{title}</h2>
        <div className="confirm-dialog-body">{children}</div>
        <div className="button-row">
          <button
            ref={cancelRef}
            className="btn btn-ghost"
            type="button"
            onClick={onCancel}
            disabled={submitting}
          >
            Batal
          </button>
          <button className="btn btn-danger" type="button" onClick={onConfirm} disabled={submitting}>
            {submitting ? busyLabel : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  )
}
