import { useActivity } from '../../api/queries';
import type { ActivityType } from '../../api/types';
import { ErrorNotice } from '../../components/ErrorNotice';
import { Loader } from '../../components/Loader';
import { StateMessage } from '../../components/StateMessage';
import { formatDateTime, formatRelative } from '../../lib/format';
import { ACTIVITY_KINDS, ACTIVITY_VIEWS, type ActivityView } from './activityViews';
import { describeActivity } from './describeActivity';

/**
 * The recent changes to one contact, newest first, drawn as a timeline.
 * `view` narrows it to edits or tag changes; that filters what is already loaded and
 * does not ask the server again.
 */
export function ActivityList({ contactId, view }: { contactId: string; view: ActivityView }) {
  const activity = useActivity(contactId);
  const shown = activity.data?.filter((item) =>
    (ACTIVITY_VIEWS[view] as readonly ActivityType[]).includes(item.type),
  );

  if (activity.isPending) return <Loader label="Loading activity" />;
  if (activity.isError) {
    return <ErrorNotice message={activity.error.message} onRetry={() => void activity.refetch()} />;
  }
  if (!shown || shown.length === 0) {
    return (
      <div className="rounded-xl border border-dashed">
        {activity.data.length === 0 ? (
          <StateMessage
            kind="empty"
            title="No activity yet"
            description="Edits and tag changes to this contact will appear here."
          />
        ) : (
          <StateMessage
            kind="empty"
            title="Nothing of this kind yet"
            description="This contact has other activity. See the Activity tab."
          />
        )}
      </div>
    );
  }

  return (
    <ol className="grid">
      {shown.map((item, index) => {
        const { icon: Icon, title } = ACTIVITY_KINDS[item.type];
        return (
          <li key={item.id} className="relative flex gap-3 pb-6 last:pb-0">
            {/* The line that joins this entry to the next one. */}
            {index < shown.length - 1 && (
              <span className="absolute top-8 bottom-0 left-3.5 w-px bg-border" />
            )}
            <span className="grid size-7 shrink-0 place-items-center rounded-md border bg-background text-muted-foreground">
              <Icon className="size-3.5" aria-hidden="true" />
            </span>
            <div className="grid min-w-0 flex-1 gap-0.5 pt-0.5">
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-medium">{title}</p>
                {/* Hovering the relative time shows the exact one. */}
                <time
                  dateTime={item.createdAt}
                  title={formatDateTime(item.createdAt)}
                  className="shrink-0 text-xs text-muted-foreground"
                >
                  {formatRelative(item.createdAt)}
                </time>
              </div>
              {describeActivity(item).map((line) => (
                <span key={line} className="text-muted-foreground">
                  {line}
                </span>
              ))}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
