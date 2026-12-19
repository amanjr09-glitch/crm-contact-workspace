import { useContacts } from './api/queries';

/**
 * Placeholder screen. It proves the client reaches the API end to end.
 * The real screens (list, detail, tags, activity) replace it.
 */
export default function App() {
  const contacts = useContacts({ limit: 5 });

  if (contacts.isPending) return <p>Loading…</p>;
  if (contacts.isError) return <p>{contacts.error.message}</p>;
  return (
    <ul>
      {contacts.data.items.map((contact) => (
        <li key={contact.id}>
          {contact.firstName} {contact.lastName}
        </li>
      ))}
    </ul>
  );
}
