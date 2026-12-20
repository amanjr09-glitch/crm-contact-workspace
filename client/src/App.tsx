import { Route, Routes } from 'react-router';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useLiveUpdates } from './api/useLiveUpdates';
import { ErrorNotice } from './components/ErrorNotice';
import { ActivityPage } from './features/activity/ActivityPage';
import { ContactDetailPage } from './features/contact-detail/ContactDetailPage';
import { ContactsListPage } from './features/contacts-list/ContactsListPage';
import { SimulatorFab } from './features/simulator/SimulatorFab';
import { useTeammates } from './features/simulator/useTeammates';
import { AppSidebar } from './layout/AppSidebar';
import { SiteHeader } from './layout/SiteHeader';

/**
 * The page frame and the two screens: a collapsible sidebar on the left, and on the
 * right a header with the page title above the current screen.
 */
export default function App() {
  // Listens for changes saved by anyone, and refreshes what is on screen.
  useLiveUpdates();
  // The simulator's pretend teammates. They do nothing until switched on in its panel.
  useTeammates();

  return (
    <TooltipProvider>
      {/* From tablet width up the app fills the window exactly, and each screen scrolls
          inside it. On a phone the page scrolls as a whole. */}
      <SidebarProvider className="md:h-svh">
        <AppSidebar />
        <SidebarInset className="min-w-0 md:min-h-0 md:overflow-hidden">
          <SiteHeader />
          <div className="flex min-h-0 flex-1 flex-col md:overflow-y-auto">
            <Routes>
              <Route path="/" element={<ContactsListPage />} />
              <Route path="/contacts/:id" element={<ContactDetailPage />} />
              <Route path="/activity" element={<ActivityPage />} />
              <Route
                path="*"
                element={
                  <div className="p-6">
                    <ErrorNotice message="This page does not exist." />
                  </div>
                }
              />
            </Routes>
          </div>
        </SidebarInset>
        {/* Always on screen, whatever the page shows, including when a page fails to load. */}
        <SimulatorFab />
        {/* Short confirmations ("Contact saved") appear here, bottom right. */}
        <Toaster position="bottom-right" />
      </SidebarProvider>
    </TooltipProvider>
  );
}
