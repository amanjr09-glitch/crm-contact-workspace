import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { ApiError } from '../../api/client';
import { useUpdateContact } from '../../api/queries';
import type { Contact } from '../../api/types';
import { ErrorNotice } from '../../components/ErrorNotice';
import { useReportDirty } from '../../components/UnsavedChangesGuard';
import { ContactFields } from './ContactFields';
import {
  diffChanges,
  FIELDS,
  rebase,
  toFormValues,
  validate,
  type FieldErrors,
  type FormValues,
} from './formLogic';

interface Props {
  contact: Contact;
  /** Called when the form closes. `saved` is true when something was written. */
  onDone: (saved: boolean) => void;
  /** Told whether the form holds edits that are not saved yet. */
  onDirtyChange: (dirty: boolean) => void;
}

export function ContactForm({ contact, onDone, onDirtyChange }: Props) {
  // `base` is the version of the contact this form was filled from. Its `version`
  // number goes to the server with the save, which is how a stale form is detected.
  const [base, setBase] = useState(contact);
  const [values, setValues] = useState<FormValues>(() => toFormValues(contact));
  const [errors, setErrors] = useState<FieldErrors>({});
  // Set when the server rejects a save because someone else saved first.
  const [theirs, setTheirs] = useState<Contact | null>(null);
  const update = useUpdateContact(contact.id);
  useReportDirty(Object.keys(diffChanges(base, values)).length > 0, onDirtyChange);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const invalid = validate(values);
    setErrors(invalid);
    if (Object.keys(invalid).length > 0) return;

    const changes = diffChanges(base, values);
    if (Object.keys(changes).length === 0) return onDone(false);

    update.mutate(
      { version: base.version, changes },
      {
        onSuccess: () => onDone(true),
        onError: (error) => {
          if (!(error instanceof ApiError)) return;
          if (error.code === 'VERSION_CONFLICT') {
            const current = (error.details as { current: Contact }).current;
            // Keep my edits, take their value for everything else, and continue from
            // their version so the next save is checked against it.
            setValues(rebase(base, values, current));
            setBase(current);
            setTheirs(current);
          } else {
            setErrors(error.fieldErrors);
          }
        },
      },
    );
  }

  function takeTheirVersion() {
    if (!theirs) return;
    setValues(toFormValues(theirs));
    setTheirs(null);
    setErrors({});
  }

  const failed =
    update.isError && !theirs && Object.keys(errors).length === 0 ? update.error : null;

  return (
    <form className="grid gap-6" onSubmit={handleSubmit} noValidate>
      <ContactFields values={values} errors={errors} onChange={setValues} />

      <div className="grid gap-3">
        {theirs && <ConflictNotice mine={values} theirs={theirs} />}
        {failed && <ErrorNotice message={`Your changes were not saved. ${failed.message}`} />}

        <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
          <Button type="button" variant="outline" onClick={() => onDone(false)}>
            Cancel
          </Button>
          {theirs && (
            <Button type="button" variant="outline" onClick={takeTheirVersion}>
              Use their version
            </Button>
          )}
          <Button type="submit" disabled={update.isPending}>
            {update.isPending ? 'Saving…' : theirs ? 'Save my changes' : 'Save changes'}
          </Button>
        </div>
      </div>
    </form>
  );
}

/** Shows, field by field, what the user typed next to what is saved now. */
function ConflictNotice({ mine, theirs }: { mine: FormValues; theirs: Contact }) {
  const saved = toFormValues(theirs);
  const differing = FIELDS.filter(({ name }) => name in diffChanges(theirs, mine));
  const empty = <em className="text-muted-foreground">empty</em>;

  return (
    <div
      className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-950 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-100"
      role="alert"
    >
      <p>
        <strong>This contact was changed by someone else while you were editing.</strong> Nothing of
        yours was saved yet.
      </p>
      {differing.length === 0 ? (
        <p className="mt-2">Their version already matches what you typed.</p>
      ) : (
        <table className="mt-2 w-full text-left">
          <thead className="text-xs">
            <tr>
              <th scope="col" className="py-1 pr-3 font-medium">
                Field
              </th>
              <th scope="col" className="py-1 pr-3 font-medium">
                Your edit
              </th>
              <th scope="col" className="py-1 font-medium">
                Saved now
              </th>
            </tr>
          </thead>
          <tbody>
            {differing.map(({ name, label }) => (
              <tr key={name} className="border-t border-amber-200 dark:border-amber-400/20">
                <th scope="row" className="py-1 pr-3 font-medium">
                  {label}
                </th>
                <td className="py-1 pr-3 break-words">{mine[name].trim() || empty}</td>
                <td className="py-1 break-words">{saved[name] || empty}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
