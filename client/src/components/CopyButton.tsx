import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

/** A small icon button that copies `value` and confirms with a toast. `label` is "email", "phone"… */
export function CopyButton({ value, label }: { value: string; label: string }) {
  async function copy() {
    await navigator.clipboard.writeText(value);
    toast.success(`Copied ${label}`);
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      className="text-muted-foreground"
      aria-label={`Copy ${label}`}
      onClick={() => void copy()}
    >
      <Copy aria-hidden="true" />
    </Button>
  );
}
