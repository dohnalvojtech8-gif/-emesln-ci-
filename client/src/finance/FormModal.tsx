import { useId, type FormEvent, type ReactNode } from 'react';
import { Button, Modal } from '../components';

/** Formulář v okně: na telefonu vyjede zdola, tlačítko zůstává pořád po ruce. */
export function FormModal({ title, submit, error, busy, danger, onSubmit, onClose, children }: {
  title: string;
  submit: string;
  error?: string | null;
  busy: boolean;
  danger?: boolean;
  onSubmit: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <Modal
      open
      title={title}
      onClose={onClose}
      footer={
        <>
          {error && (
            <span className="nd-field__error nd-modal__error" role="alert">
              {error}
            </span>
          )}
          <Button type="submit" form={id} variant={danger ? 'danger' : 'primary'} loading={busy}>
            {submit}
          </Button>
        </>
      }
    >
      <form
        id={id}
        className="nd-form"
        noValidate
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        {children}
      </form>
    </Modal>
  );
}
