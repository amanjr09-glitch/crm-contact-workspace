import { ChevronDown, Circle, CircleCheck, Copy, Mail, Pencil, Phone, Trash2 } from 'lucide-react';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useActivity, useContact } from '../../api/queries';
import type { Contact } from '../../api/types';
import { CompanyLogo } from '../../components/CompanyLogo';
import { ContactAvatar } from '../../components/ContactAvatar';
import { CopyButton } from '../../components/CopyButton';
import { StateMessage } from '../../components/StateMessage';
import { MAX_TAGS_SHOWN, MoreTags } from '../../components/MoreTags';
import { Truncate } from '../../components/Truncate';
import { notInDemo } from '../../lib/demo';
import { formatDateTime, formatRelative, hueFor } from '../../lib/format';
import { setSimulatorTarget } from '../../lib/simulatorTarget';
import { ActivityList } from '../activity/ActivityList';
import type { ActivityView } from '../activity/activityViews';
import { describeActivity } from '../activity/describeActivity';
import { ContactTags } from '../tags/ContactTags';
import { completeness } from './completeness';
import { ContactForm } from './ContactForm';

/** The tabs that filter the activity feed. These are real. */
const ACTIVITY_TABS: { value: ActivityView; label: string }[] = [
  { value: 'all', label: 'Activity' },
  { value: 'edits', label: 'Contact updates' },
  { value: 'tags', label: 'Tag changes' },
];

/** Tabs shown for layout only. Each one explains that it is not part of this demo. */
const PLACEHOLDER_TABS = ['Notes', 'Emails', 'Files'];

const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

/**
 * One contact's profile. The main column has the header with its actions, the latest
 * change, and the activity feed under tabs. The panel on the right has the contact's
 * details, how complete the record is, and its tags. Editing happens in a dialog.
 */
export function ContactDetailPage() {
  const { id = '' } = useParams();
  const contact = useContact(id);
  if (contact.isPending) {
    return (
      <div className="grid gap-4 p-4 lg:p-6" role="status" aria-label="Loading contact">
        <div className="flex items-center gap-3">
          <Skeleton className="size-14 rounded-xl" />
          <div className="grid gap-2">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-4 w-32" />
          </div>
        </div>
        <Skeleton className="h-24 rounded-lg" />
      </div>
    );
  }

  if (contact.isError) {
    const status = 'status' in contact.error ? contact.error.status : undefined;
    return status === 404 ? (
      <StateMessage
        kind="not-found"
        title="This contact does not exist."
        description="It may have been removed, or the link may be wrong."
      >
        <Button variant="outline" asChild>
          <Link to="/">Back to contacts</Link>
        </Button>
      </StateMessage>
    ) : (
      <StateMessage
        kind={status === 0 ? 'offline' : 'error'}
        title="This contact could not be loaded"
        description={contact.error.message}
      >
        <Button type="button" variant="outline" onClick={() => void contact.refetch()}>
          Try again
        </Button>
      </StateMessage>
    );
  }

  return <Profile contact={contact.data} />;
}

/** The loaded profile. A separate component so its state starts once the contact is there. */
function Profile({ contact }: { contact: Contact }) {
  // The list's "Edit" menu item arrives with { edit: true }, which opens the dialog at once.
  const openedForEdit = (useLocation().state as { edit?: boolean } | null)?.edit === true;
  const [editing, setEditing] = useState(openedForEdit);
  const id = contact.id;
  // Point the simulator at this contact while its profile is open.
  useEffect(() => setSimulatorTarget(contact), [contact]);

  function closeForm(saved: boolean) {
    setEditing(false);
    if (saved) toast.success('Contact saved');
  }

  return (
    <div className="grid flex-1 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-5 p-4 lg:p-6">
        <ProfileHeader contact={contact} onEdit={() => setEditing(true)} />
        <LatestActivity contactId={id} />

        <Tabs defaultValue="all" className="gap-5">
          <div className="overflow-x-auto border-b">
            <TabsList variant="line" className="h-10">
              {ACTIVITY_TABS.map((tab) => (
                <TabsTrigger key={tab.value} value={tab.value} className="px-3">
                  {tab.label}
                </TabsTrigger>
              ))}
              {PLACEHOLDER_TABS.map((tab) => (
                <TabsTrigger key={tab} value={tab} className="px-3">
                  {tab}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          {ACTIVITY_TABS.map((tab) => (
            <TabsContent key={tab.value} value={tab.value}>
              <ActivityList contactId={id} view={tab.value} />
            </TabsContent>
          ))}

          {PLACEHOLDER_TABS.map((tab) => (
            <TabsContent key={tab} value={tab}>
              <div className="grid justify-items-center gap-1 rounded-xl border border-dashed px-4 py-14 text-center">
                <p className="font-medium">{tab} are not part of this demo</p>
                <p className="text-muted-foreground">
                  The tab is shown for layout only. The assignment covers contacts, tags and
                  activity.
                </p>
              </div>
            </TabsContent>
          ))}
        </Tabs>
      </div>

      <aside className="border-t lg:border-t-0 lg:border-l" aria-label="Contact details">
        <PanelSection title="Contact information">
          <ContactInformation contact={contact} />
        </PanelSection>
        <PanelSection title="Profile completeness">
          <CompletenessList contact={contact} />
        </PanelSection>
        <PanelSection title="Tags">
          <ContactTags contact={contact} />
        </PanelSection>
        <PanelSection title="Insights">
          <Insights contact={contact} />
        </PanelSection>
      </aside>

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-h-[90vh] gap-0 overflow-y-auto p-0 sm:max-w-xl">
          <DialogHeader className="p-6 pb-4">
            <DialogTitle className="text-xl tracking-tight">Edit contact</DialogTitle>
            <DialogDescription>Update this contact's name and details.</DialogDescription>
          </DialogHeader>
          {/* A banner whose gradient is built from the contact's own hue. */}
          <div
            className="hue-cover h-24"
            style={
              {
                '--hue': hueFor(contact.firstName + contact.lastName),
              } as CSSProperties
            }
            aria-hidden="true"
          />
          <div className="-mt-8 px-6 pb-6">
            <ContactAvatar
              firstName={contact.firstName}
              lastName={contact.lastName}
              avatarUrl={contact.avatarUrl}
              className="mb-5 size-16 border-4 border-background [&_[data-slot=avatar-fallback]]:text-xl"
            />
            {/* Mounted only while the dialog is open, so it always starts from the saved values. */}
            <ContactForm contact={contact} onDone={closeForm} />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Avatar, name with the contact's tags, company, and the actions. */
function ProfileHeader({ contact, onEdit }: { contact: Contact; onEdit: () => void }) {
  const { firstName, lastName, email, phone, company, tags, avatarUrl } = contact;

  async function copyEmail() {
    if (!email) return;
    await navigator.clipboard.writeText(email);
    toast.success('Copied email');
  }

  return (
    <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
      <div className="flex min-w-0 items-center gap-4">
        <ContactAvatar
          firstName={firstName}
          lastName={lastName}
          avatarUrl={avatarUrl}
          className="size-14 rounded-xl [&_[data-slot=avatar-fallback]]:rounded-xl [&_[data-slot=avatar-fallback]]:text-lg"
        />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="min-w-0 text-xl font-semibold tracking-tight">
              <Truncate text={`${firstName} ${lastName}`} className="max-w-md" />
            </h1>
            {/* The first few tags as a quick label; all of them are managed in the panel. */}
            {tags.slice(0, MAX_TAGS_SHOWN).map((tag) => (
              <Badge key={tag.id} variant="secondary" aria-hidden="true">
                {tag.name}
              </Badge>
            ))}
            <MoreTags names={tags.slice(MAX_TAGS_SHOWN).map((tag) => tag.name)} />
          </div>
          <div className="flex items-center gap-1.5 text-muted-foreground">
            {company && <CompanyLogo name={company} className="size-4 text-[0.5625rem]" />}
            <Truncate text={company ?? 'No company'} className="max-w-md" />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={onEdit}>
          <Pencil aria-hidden="true" />
          Edit contact
        </Button>
        {email && (
          <Button variant="outline" asChild>
            <a href={`mailto:${email}`}>
              <Mail aria-hidden="true" />
              Send email
            </a>
          </Button>
        )}
        {phone && (
          <Button variant="outline" asChild>
            <a href={telHref(phone)}>
              <Phone aria-hidden="true" />
              Call
            </a>
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline">
              More
              <ChevronDown aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            {email && (
              <DropdownMenuItem onSelect={() => void copyEmail()}>
                <Copy aria-hidden="true" />
                Copy email
              </DropdownMenuItem>
            )}
            {email && <DropdownMenuSeparator />}
            <DropdownMenuItem variant="destructive" onSelect={() => notInDemo('Deleting contacts')}>
              <Trash2 aria-hidden="true" />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

/** A highlighted note with the most recent change. Hidden until there is one. */
function LatestActivity({ contactId }: { contactId: string }) {
  // The same request as the feed below, so it is answered from the cache.
  const latest = useActivity(contactId).data?.[0];
  if (!latest) return null;

  return (
    <section aria-label="Latest change">
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <h2 className="font-medium">Latest change</h2>
        <span className="text-xs text-muted-foreground" title={formatDateTime(latest.createdAt)}>
          {formatRelative(latest.createdAt)}
        </span>
      </div>
      <div className="grid gap-0.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100">
        {describeActivity(latest).map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </section>
  );
}

/** One block of the right-hand panel, with a heading that folds it away. */
function PanelSection({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <section className="border-b px-5 py-4 last:border-b-0">
      <h2>
        <button
          type="button"
          className="flex w-full items-center justify-between rounded-sm font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {title}
          <ChevronDown
            className={`size-4 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
      </h2>
      {open && <div className="pt-3">{children}</div>}
    </section>
  );
}

/** A label on the left and its value on the right, as used in the panel. */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="flex min-w-0 items-center gap-1">{children}</dd>
    </div>
  );
}

function ContactInformation({ contact }: { contact: Contact }) {
  const none = <span className="text-muted-foreground">Not set</span>;
  return (
    <dl className="grid gap-2.5">
      <Row label="Full name">
        <Truncate text={`${contact.firstName} ${contact.lastName}`} />
      </Row>
      <Row label="Email">
        {contact.email ? (
          <>
            <a className="min-w-0 hover:underline" href={`mailto:${contact.email}`}>
              <Truncate text={contact.email} />
            </a>
            <CopyButton value={contact.email} label="email" />
          </>
        ) : (
          none
        )}
      </Row>
      <Row label="Phone">
        {contact.phone ? (
          <>
            <a className="min-w-0 hover:underline" href={telHref(contact.phone)}>
              <Truncate text={contact.phone} />
            </a>
            <CopyButton value={contact.phone} label="phone" />
          </>
        ) : (
          none
        )}
      </Row>
      <Row label="Company">
        {contact.company ? (
          <span className="flex min-w-0 items-center gap-1.5">
            <CompanyLogo name={contact.company} />
            <Truncate text={contact.company} />
          </span>
        ) : (
          none
        )}
      </Row>
    </dl>
  );
}

/** A checklist of the details this contact still lacks, with a progress bar. */
function CompletenessList({ contact }: { contact: Contact }) {
  const { percent, steps } = completeness(contact);
  const done = steps.filter((step) => step.done).length;

  return (
    <div className="grid gap-3">
      <div className="flex items-baseline justify-between">
        <span className="text-muted-foreground">
          {done} of {steps.length} details filled in
        </span>
        <span className="font-semibold">{percent}%</span>
      </div>
      <div
        className="h-1.5 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label="Profile completeness"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
      </div>
      <ul className="grid gap-2">
        {steps.map((step) => (
          <li key={step.label} className="flex items-center gap-2">
            {step.done ? (
              <CircleCheck className="size-4 text-success" aria-label="Done" />
            ) : (
              <Circle className="size-4 text-muted-foreground" aria-label="To do" />
            )}
            <span className={step.done ? 'text-muted-foreground line-through' : undefined}>
              {step.label}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Insights({ contact }: { contact: Contact }) {
  return (
    <dl className="grid gap-2.5">
      <Row label="Contact added">{formatDateTime(contact.createdAt)}</Row>
      <Row label="Last updated">
        <span title={formatDateTime(contact.updatedAt)}>{formatRelative(contact.updatedAt)}</span>
      </Row>
      {/* The number the server compares on save to detect a conflicting edit. */}
      <Row label="Record version">{contact.version}</Row>
    </dl>
  );
}
