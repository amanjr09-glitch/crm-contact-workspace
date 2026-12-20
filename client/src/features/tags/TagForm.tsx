import { useId, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useTags } from '../../api/queries';

interface Props {
  label: string;
  pending: boolean;
  onSubmit: (name: string) => void;
}

/**
 * A text box that suggests existing tags (the browser's own <datalist>) but also
 * accepts a new name. Used on the detail page and in the bulk bar.
 */
export function TagForm({ label, pending, onSubmit }: Props) {
  const [name, setName] = useState('');
  const tags = useTags();
  const id = useId();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    onSubmit(name.trim());
    setName('');
  }

  return (
    <form className="flex gap-2" onSubmit={handleSubmit}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Input
        id={id}
        className="h-8 min-w-0 flex-1 bg-card"
        list={`${id}-options`}
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="Tag name"
        maxLength={30}
        autoComplete="off"
      />
      <datalist id={`${id}-options`}>
        {tags.data?.map((tag) => (
          <option key={tag.id} value={tag.name} />
        ))}
      </datalist>
      <Button type="submit" variant="outline" size="sm" disabled={pending || !name.trim()}>
        {pending ? 'Adding…' : 'Add tag'}
      </Button>
    </form>
  );
}
