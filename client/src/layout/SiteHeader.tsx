import { useIsMutating, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, LoaderCircle, RefreshCw } from 'lucide-react';
import { Link, useLocation, useMatch } from 'react-router';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { useContact } from '../api/queries';
import { Truncate } from '../components/Truncate';
import { notInDemo } from '../lib/demo';
import { clearUpdates, useUpdateCount } from '../lib/liveChanges';
import { ThemeToggle } from './ThemeToggle';

/** The bar above every screen: the sidebar toggle, where you are, and the theme switch. */
export function SiteHeader() {
  const contactId = useMatch('/contacts/:id')?.params.id ?? '';
  const onActivity = useMatch('/activity') !== null;
  // Already cached by the contact page, so this does not cause a second request.
  const contact = useContact(contactId);
  // The list passes its search/filter/page along, so the breadcrumb returns to the same place.
  const updates = useUpdateCount();
  const saving = useIsMutating() > 0;
  const queryClient = useQueryClient();
  const listSearch = (useLocation().state as { listSearch?: string } | null)?.listSearch ?? '';

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4 lg:px-6">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mx-1 data-[orientation=vertical]:h-4" />
      <Breadcrumb>
        <BreadcrumbList className="flex-nowrap">
          <BreadcrumbItem>
            {onActivity ? (
              <BreadcrumbPage>Activity</BreadcrumbPage>
            ) : contactId ? (
              <BreadcrumbLink asChild>
                <Link to={{ pathname: '/', search: listSearch }}>Contacts</Link>
              </BreadcrumbLink>
            ) : (
              <BreadcrumbPage>Contacts</BreadcrumbPage>
            )}
          </BreadcrumbItem>
          {contact.data && (
            <>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>
                  <Truncate
                    text={`${contact.data.firstName} ${contact.data.lastName}`}
                    className="max-w-40 sm:max-w-64"
                  />
                </BreadcrumbPage>
              </BreadcrumbItem>
            </>
          )}
        </BreadcrumbList>
      </Breadcrumb>
      {/* Changes made by other people since the user last looked. "Show" reloads the list. */}
      {updates > 0 && (
        <Button
          type="button"
          size="sm"
          className="mx-auto rounded-full"
          onClick={() => {
            clearUpdates();
            void queryClient.invalidateQueries({ queryKey: ['contacts'] });
          }}
        >
          <RefreshCw aria-hidden="true" />
          {updates} {updates === 1 ? 'update' : 'updates'} from teammates
          <span className="rounded-full bg-primary-foreground px-2 text-primary">Show</span>
        </Button>
      )}
      <div className="ml-auto flex items-center gap-1">
        <span
          className="mr-2 hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex"
          role="status"
        >
          {saving ? (
            <>
              <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
              Saving…
            </>
          ) : (
            <>
              <Check className="size-3.5" aria-hidden="true" />
              All changes saved
            </>
          )}
        </span>
        {/* The bell and the account avatar are placeholders. The theme switch is real. */}
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Notifications"
          onClick={() => notInDemo('Notifications')}
        >
          <Bell aria-hidden="true" />
        </Button>
        <ThemeToggle />
        <button
          type="button"
          className="ml-2 rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          aria-label="Your account"
          onClick={() => notInDemo('The account menu')}
        >
          <Avatar className="size-8">
            <AvatarFallback className="text-xs font-medium">You</AvatarFallback>
          </Avatar>
        </button>
      </div>
    </header>
  );
}
