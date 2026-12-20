import { toast } from 'sonner';

/**
 * A few buttons exist only to show how the finished product would look (Export, Delete,
 * the extra menu items). The assignment does not ask for them, so
 * clicking one says so instead of pretending to work.
 */
export const notInDemo = (what: string) =>
  toast.info(`${what} is not part of this demo`, {
    description: 'It is shown for layout only.',
  });
