import { UserRoundPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ApiError } from '../../api/client';
import { useCreateContact } from '../../api/queries';
import { ContactAvatar } from '../../components/ContactAvatar';
import { ErrorNotice } from '../../components/ErrorNotice';
import { useReportDirty, useUnsavedChangesGuard } from '../../components/UnsavedChangesGuard';
import { ContactFields } from './ContactFields';
import { EMPTY_VALUES, toNewContact, validate, type FieldErrors } from './formLogic';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** The dialog behind the "Add contact" button. On success it opens the new contact's profile. */
export function AddContactDialog({ open, onOpenChange }: Props) {
  const guard = useUnsavedChangesGuard(() => onOpenChange(false));

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : guard.requestClose())}>
      <DialogContent className="max-h-[90vh] gap-6 overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-xl tracking-tight">Add contact</DialogTitle>
          <DialogDescription>
            Only the name is required. Everything else can be added later from the profile.
          </DialogDescription>
        </DialogHeader>
        {/* Mounted only while the dialog is open, so it is empty again next time. */}
        <AddContactForm onCancel={guard.requestClose} onDirtyChange={guard.setDirty} />
        {guard.warning}
      </DialogContent>
    </Dialog>
  );
}

function AddContactForm(props: { onCancel: () => void; onDirtyChange: (dirty: boolean) => void }) {
  const { onCancel, onDirtyChange } = props;
  const [values, setValues] = useState(EMPTY_VALUES);
  useReportDirty(
    Object.values(values).some((value) => value.trim() !== ''),
    onDirtyChange,
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const create = useCreateContact();
  const navigate = useNavigate();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    // The same checks as the edit form, then the server checks again.
    const invalid = validate(values);
    setErrors(invalid);
    if (Object.keys(invalid).length > 0) return;

    create.mutate(toNewContact(values), {
      onSuccess: (contact) => {
        toast.success(`${contact.firstName} ${contact.lastName} added`);
        navigate(`/contacts/${contact.id}`);
      },
      // For example "Another contact already uses this email", shown under the field.
      onError: (error) => {
        if (error instanceof ApiError) setErrors(error.fieldErrors);
      },
    });
  }

  const name = `${values.firstName} ${values.lastName}`.trim();
  const failed = create.isError && Object.keys(errors).length === 0 ? create.error : null;

  return (
    <form className="grid gap-6" onSubmit={handleSubmit} noValidate>
      {/* A preview that fills in as the user types, so the form feels like a profile. */}
      <div className="flex items-center gap-3 rounded-lg border bg-muted/50 p-3">
        {name ? (
          <ContactAvatar
            firstName={values.firstName.trim()}
            lastName={values.lastName.trim()}
            className="size-11 [&_[data-slot=avatar-fallback]]:bg-background [&_[data-slot=avatar-fallback]]:text-sm"
          />
        ) : (
          <span className="grid size-11 place-items-center rounded-full bg-background text-muted-foreground">
            <UserRoundPlus className="size-5" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0" aria-hidden="true">
          <p className="truncate font-medium">{name || 'New contact'}</p>
          <p className="truncate text-xs text-muted-foreground">
            {[values.company.trim(), values.email.trim()].filter(Boolean).join(' · ') ||
              'Their details will appear here as you type'}
          </p>
        </div>
      </div>

      <ContactFields values={values} errors={errors} onChange={setValues} />

      <div className="grid gap-3">
        {failed && <ErrorNotice message={`The contact was not added. ${failed.message}`} />}
        <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? 'Adding…' : 'Add contact'}
          </Button>
        </div>
      </div>
    </form>
  );
}
