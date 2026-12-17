import { useEffect, useRef, useState, type ReactNode } from "react";
import { Wrench, X } from "lucide-react";

export function Modal({ children, close }: { children: ReactNode; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="auth-modal"
      aria-labelledby="dialog-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) {
          const box = dialog.current.getBoundingClientRect();
          if (
            e.clientX < box.left ||
            e.clientX > box.right ||
            e.clientY < box.top ||
            e.clientY > box.bottom
          )
            close();
        }
      }}
    >
      <button className="modal-close" onClick={close} aria-label="Close">
        <X size={19} />
      </button>
      <div className="modal-brand">
        <span className="brand-mark">
          <Wrench size={18} />
        </span>
        Mystri
      </div>
      {children}
    </dialog>
  );
}

export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return {
    busy,
    run,
    clearError: () => setError(""),
    error: error && (
      <p role="alert" className="form-error">
        {error}
      </p>
    )
  };
}

export function Pager({
  page,
  more,
  change
}: {
  page: number;
  more: boolean;
  change: (n: number) => void;
}) {
  if (!more && page === 1) return null;
  return (
    <div className="actions pager">
      <button className="contact-button" disabled={page === 1} onClick={() => change(page - 1)}>
        Previous
      </button>
      <span>Page {page}</span>
      <button className="contact-button" disabled={!more} onClick={() => change(page + 1)}>
        Next
      </button>
    </div>
  );
}
