import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FIELD_GROUPS, FIELDS, type FieldErrors, type FormValues } from './formLogic';

interface Props {
  values: FormValues;
  errors: FieldErrors;
  onChange: (values: FormValues) => void;
}

/**
 * The inputs of a contact, grouped under headings. Each input has its label, a note
 * saying whether it is optional, and a line of help that turns into the error message
 * when the value is not accepted. Shared by the Edit and Add contact dialogs.
 */
export function ContactFields({ values, errors, onChange }: Props) {
  return FIELD_GROUPS.map((group) => (
    <fieldset key={group.title} className="grid min-w-0 gap-3">
      <legend className="mb-3 text-sm font-semibold">{group.title}</legend>
      <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
        {FIELDS.filter((field) => group.fields.includes(field.name)).map((field) => {
          const error = errors[field.name];
          const helpId = `${field.name}-help`;
          return (
            <div
              key={field.name}
              // A group with a single field lets it span the full width.
              className={group.fields.length === 1 ? 'grid gap-1.5 sm:col-span-2' : 'grid gap-1.5'}
            >
              <div className="flex items-baseline justify-between gap-2">
                <Label htmlFor={field.name}>{field.label}</Label>
                {!field.required && <span className="text-xs text-muted-foreground">Optional</span>}
              </div>
              <Input
                id={field.name}
                type={field.type}
                placeholder={field.placeholder}
                autoComplete={field.autoComplete}
                value={values[field.name]}
                onChange={(event) => onChange({ ...values, [field.name]: event.target.value })}
                aria-required={field.required}
                aria-invalid={error ? true : undefined}
                aria-describedby={error || field.hint ? helpId : undefined}
              />
              {error ? (
                <p id={helpId} className="text-xs font-medium text-destructive">
                  {error}
                </p>
              ) : (
                field.hint && (
                  <p id={helpId} className="text-xs text-muted-foreground">
                    {field.hint}
                  </p>
                )
              )}
            </div>
          );
        })}
      </div>
    </fieldset>
  ));
}
