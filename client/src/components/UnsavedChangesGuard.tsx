import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const isReloadShortcut = (event: KeyboardEvent) =>
  event.key === 'F5' || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'r');

/**
 * Stops a form in a dialog from being closed or reloaded away while it has unsaved input.
 *
 * - The form reports whether it has unsaved input through `setDirty`.
 * - Everything that closes the dialog calls `requestClose`, which asks first when dirty.
 * - The reload shortcuts (Cmd+R, Ctrl+R, F5) are caught and ask the same way.
 * - `warning` is the modal that asks. Render it inside the form's dialog.
 * - The browser's reload button and closing the tab cannot be caught by a page. Those get
 *   the browser's own "Leave site?" prompt, which is the only thing browsers allow there.
 */
export function useUnsavedChangesGuard(close: () => void) {
  const [dirty, setDirty] = useState(false);
  /** What the user tried to do, while the modal is asking about it. */
  const [asking, setAsking] = useState<'close' | 'reload' | null>(null);
  /** Set once the user has agreed to reload, so the browser does not ask a second time. */
  const reloadAgreed = useRef(false);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (!reloadAgreed.current) event.preventDefault();
    };
    const catchReload = (event: KeyboardEvent) => {
      if (!isReloadShortcut(event)) return;
      event.preventDefault();
      setAsking('reload');
    };
    window.addEventListener('beforeunload', warn);
    window.addEventListener('keydown', catchReload);
    return () => {
      window.removeEventListener('beforeunload', warn);
      window.removeEventListener('keydown', catchReload);
    };
  }, [dirty]);

  const requestClose = () => (dirty ? setAsking('close') : close());

  function discard() {
    if (asking === 'reload') {
      reloadAgreed.current = true;
      window.location.reload();
      return;
    }
    setAsking(null);
    close();
  }

  const warning = (
    <Dialog open={asking !== null} onOpenChange={(open) => !open && setAsking(null)}>
      <DialogContent showCloseButton={false} className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {asking === 'reload' ? 'Reload and lose your changes?' : 'Discard unsaved changes?'}
          </DialogTitle>
          <DialogDescription>
            What you typed has not been saved. If you{' '}
            {asking === 'reload' ? 'reload the page' : 'close this form'} now, it will be lost.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setAsking(null)}>
            Keep editing
          </Button>
          <Button type="button" variant="destructive" onClick={discard}>
            {asking === 'reload' ? 'Reload anyway' : 'Discard changes'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  return { setDirty, requestClose, warning };
}

/** For the form: reports `dirty` to the guard, and clears it when the form goes away. */
export function useReportDirty(dirty: boolean, onDirtyChange: (dirty: boolean) => void) {
  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);
}
