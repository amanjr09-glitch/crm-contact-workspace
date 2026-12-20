import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { initials } from '../lib/format';
import { cn } from '../lib/utils';

interface Props {
  firstName: string;
  lastName: string;
  /** The picture to show. Without one, or if it fails to load, the initials are shown. */
  avatarUrl?: string | null;
  className?: string;
}

/** A contact's round profile picture, with their initials as the fallback. */
export function ContactAvatar({ firstName, lastName, avatarUrl, className }: Props) {
  return (
    <Avatar className={cn('size-6', className)} aria-hidden="true">
      {avatarUrl && <AvatarImage src={avatarUrl} alt="" loading="lazy" />}
      <AvatarFallback className="text-[0.6875rem] font-medium text-muted-foreground">
        {initials(firstName, lastName)}
      </AvatarFallback>
    </Avatar>
  );
}
