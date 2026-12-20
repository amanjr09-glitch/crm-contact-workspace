import { CircleAlert } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

interface Props {
  message: string;
  /** When given, a button that runs it is shown next to the message. */
  onRetry?: () => void;
  retryLabel?: string;
}

/** The one way the app shows a failed request. */
export function ErrorNotice({ message, onRetry, retryLabel = 'Try again' }: Props) {
  return (
    <Alert variant="destructive">
      <CircleAlert />
      <AlertDescription className="flex w-full flex-wrap items-center justify-between gap-3 text-destructive">
        <span>{message}</span>
        {onRetry && (
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            {retryLabel}
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}
