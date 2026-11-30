// Promise-based replacement for window.confirm. <ConfirmHost /> (mounted once in the root layout) shows the dialog.
export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red confirm button, for delete / remove / revoke. */
  destructive?: boolean;
}

type ConfirmListener = (opts: ConfirmOptions, resolve: (ok: boolean) => void) => void;

let listener: ConfirmListener | null = null;

export function setConfirmListener(l: ConfirmListener | null) {
  listener = l;
}

/** Resolves true on confirm, false on cancel / Escape / close. */
export function confirmDialog(opts: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    if (!listener) {
      console.error("confirmDialog: <ConfirmHost /> is not mounted");
      resolve(false);
      return;
    }
    listener(opts, resolve);
  });
}
