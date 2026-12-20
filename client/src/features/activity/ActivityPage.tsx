import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useWorkspaceActivity } from '../../api/queries';
import { StateMessage } from '../../components/StateMessage';
import { Truncate } from '../../components/Truncate';
import { formatDateTime, formatRelative } from '../../lib/format';
import { ACTIVITY_KINDS } from './activityViews';
import { describeActivity } from './describeActivity';

/**
 * Every change made to any contact, newest first: who was changed, what kind of change,
 * and the details. It is the same activity each profile shows, for the whole workspace.
 * Older entries load a page at a time, and new ones appear as teammates save.
 */
export function ActivityPage() {
  const activity = useWorkspaceActivity();
  const items = activity.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div className="flex min-w-0 flex-col gap-5 p-4 md:h-full md:min-h-0 lg:p-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Activity</h1>
        <p className="text-muted-foreground">
          Every edit and tag change across all contacts, newest first.
        </p>
      </div>

      <section
        aria-label="Workspace activity"
        className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border bg-card"
      >
        {activity.isPending && <p className="p-4 text-muted-foreground">Loading activity…</p>}

        {activity.isError && items.length === 0 && (
          <div className="grid flex-1 place-items-center">
            <StateMessage
              kind={'status' in activity.error && activity.error.status === 0 ? 'offline' : 'error'}
              title="The activity could not be loaded"
              description={activity.error.message}
            >
              <Button type="button" variant="outline" onClick={() => void activity.refetch()}>
                Try again
              </Button>
            </StateMessage>
          </div>
        )}

        {activity.isSuccess && items.length === 0 && (
          <div className="grid flex-1 place-items-center">
            <StateMessage
              kind="empty"
              title="No activity yet"
              description="Edits and tag changes to any contact will appear here."
            />
          </div>
        )}

        {items.length > 0 && (
          // The table's own wrapper scrolls, so the header row can stick (as on Contacts).
          <div className="min-h-0 flex-1 md:[&_[data-slot=table-container]]:h-full md:[&_[data-slot=table-container]]:overflow-auto">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-muted">
                <TableRow>
                  <TableHead>Contact</TableHead>
                  <TableHead>Change</TableHead>
                  <TableHead>Details</TableHead>
                  <TableHead className="text-right">When</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => {
                  const { icon: Icon, title } = ACTIVITY_KINDS[item.type];
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="font-medium">
                        <Link to={`/contacts/${item.contactId}`} className="hover:underline">
                          <Truncate text={item.contactName} className="max-w-56" />
                        </Link>
                      </TableCell>
                      <TableCell>
                        <span className="flex items-center gap-2 whitespace-nowrap">
                          <Icon className="size-3.5 text-muted-foreground" aria-hidden="true" />
                          {title}
                        </span>
                      </TableCell>
                      <TableCell className="whitespace-normal text-muted-foreground">
                        {describeActivity(item).map((line) => (
                          <span key={line} className="block">
                            {line}
                          </span>
                        ))}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap text-muted-foreground">
                        {/* Hovering the relative time shows the exact one. */}
                        <time dateTime={item.createdAt} title={formatDateTime(item.createdAt)}>
                          {formatRelative(item.createdAt)}
                        </time>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

        {activity.hasNextPage && (
          <div className="flex justify-center border-t px-4 py-3">
            <Button
              type="button"
              variant="outline"
              disabled={activity.isFetchingNextPage}
              onClick={() => void activity.fetchNextPage()}
            >
              {activity.isFetchingNextPage ? 'Loading…' : 'Load older activity'}
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
