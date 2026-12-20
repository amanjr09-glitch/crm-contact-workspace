import { Pencil, Tag, type LucideIcon } from 'lucide-react';
import type { ActivityType } from '../../api/types';
/** What each tab of the profile shows: which activity types it keeps. */
export const ACTIVITY_VIEWS = {
  all: ['CONTACT_UPDATED', 'TAG_ADDED', 'TAG_REMOVED'],
  edits: ['CONTACT_UPDATED'],
  tags: ['TAG_ADDED', 'TAG_REMOVED'],
} as const;

export type ActivityView = keyof typeof ACTIVITY_VIEWS;

/** The icon and heading for each kind of activity. */
export const ACTIVITY_KINDS: Record<ActivityType, { icon: LucideIcon; title: string }> = {
  CONTACT_UPDATED: { icon: Pencil, title: 'Contact updated' },
  TAG_ADDED: { icon: Tag, title: 'Tag added' },
  TAG_REMOVED: { icon: Tag, title: 'Tag removed' },
};
