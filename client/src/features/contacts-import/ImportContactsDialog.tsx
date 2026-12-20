import { useQueryClient } from '@tanstack/react-query';
import { CircleCheck, FileSpreadsheet, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { importContacts } from '../../api/contacts';
import { ErrorNotice } from '../../components/ErrorNotice';
import { csvToContacts, type ParsedImport } from './csvImport';

/** How many contacts go in one request. The server accepts up to 500. */
const BATCH_SIZE = 200;
/** A file bigger than this is refused: it should be split, or imported another way. */
const MAX_ROWS = 20_000;
/** How many problem lines are listed before "and N more". */
const SHOWN_PROBLEMS = 6;

const SAMPLE =
  'First name,Last name,Email,Phone,Company,Tags\r\n' +
  'Dana,Lee,dana.lee@example.com,+1 415 555 0100,Acme Corp,Lead; VIP\r\n' +
  'Sam,Okafor,sam.okafor@example.com,,Globex,Customer\r\n';

const contacts = (count: number) =>
  count === 1 ? '1 contact' : `${count.toLocaleString('en')} contacts`;

interface Finished {
  created: number;
  /** Lines of the file that did not get in, each with the reason. */
  notes: string[];
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** The dialog behind the "Import" button. */
export function ImportContactsDialog({ open, onOpenChange }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] gap-5 overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-xl tracking-tight">Import contacts</DialogTitle>
          <DialogDescription>
            Add many contacts at once from a CSV file, such as an export from a spreadsheet.
          </DialogDescription>
        </DialogHeader>
        {/* Mounted only while the dialog is open, so it starts fresh each time. */}
        <ImportSteps onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

/**
 * Three steps in one place: choose a file, look at what was found in it (nothing is
 * sent until the user agrees), then import it in batches and show what happened.
 */
function ImportSteps({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [fileName, setFileName] = useState('');
  const [parsed, setParsed] = useState<ParsedImport | null>(null);
  // While importing: how many rows have been sent so far.
  const [sent, setSent] = useState<number | null>(null);
  const [finished, setFinished] = useState<Finished | null>(null);
  const [failure, setFailure] = useState('');

  async function readFile(file: File | undefined) {
    if (!file) return;
    setFileName(file.name);
    setFinished(null);
    setFailure('');
    const result = csvToContacts(await file.text());
    setParsed(
      result.ready.length > MAX_ROWS
        ? {
            ...result,
            fileProblem: `This file has more than ${MAX_ROWS.toLocaleString('en')} contacts. Split it into smaller files.`,
          }
        : result,
    );
  }

  async function runImport(rows: ParsedImport['ready']) {
    const done: Finished = { created: 0, notes: [] };
    setFailure('');
    setSent(0);
    try {
      for (let start = 0; start < rows.length; start += BATCH_SIZE) {
        const batch = rows.slice(start, start + BATCH_SIZE);
        const result = await importContacts(batch.map((row) => row.contact));
        done.created += result.created;
        // The server answers with positions inside the batch. Turn them into file lines.
        for (const index of result.duplicates) {
          done.notes.push(`Line ${batch[index]!.line}: skipped, this email is already used`);
        }
        for (const { index, fields } of result.invalid) {
          done.notes.push(`Line ${batch[index]!.line}: ${Object.values(fields)[0]}`);
        }
        setSent(start + batch.length);
      }
      setFinished(done);
    } catch (error) {
      // Batches that went through stay imported. Running it again skips them as duplicates
      // when they have an email.
      setFailure(`The import stopped after ${contacts(done.created)}. ${(error as Error).message}`);
    } finally {
      setSent(null);
      void queryClient.invalidateQueries({ queryKey: ['contacts'] });
      void queryClient.invalidateQueries({ queryKey: ['tags'] });
      void queryClient.invalidateQueries({ queryKey: ['companies'] });
    }
  }

  if (finished) {
    return (
      <div className="grid gap-4">
        <div className="flex items-center gap-3 rounded-lg border border-success/40 bg-success/5 p-4">
          <CircleCheck className="size-5 shrink-0 text-success" aria-hidden="true" />
          <p className="font-medium">{contacts(finished.created)} imported</p>
        </div>
        <ProblemList title={`${finished.notes.length} not imported`} lines={finished.notes} />
        <div className="flex justify-end border-t pt-4">
          <Button type="button" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    );
  }

  const ready = parsed?.ready ?? [];
  const problems = parsed?.problems ?? [];
  const importing = sent !== null;

  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="import-file">CSV file</Label>
        <Input
          id="import-file"
          type="file"
          accept=".csv,text/csv"
          disabled={importing}
          onChange={(event) => void readFile(event.target.files?.[0])}
        />
        <p className="text-xs text-muted-foreground">
          The first line names the columns. First name and Last name are needed; Email, Phone,
          Company and Tags (separated by ";") are optional. A file from the Export button works as
          it is.{' '}
          <a
            className="font-medium text-foreground underline underline-offset-2"
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE)}`}
            download="contacts-sample.csv"
          >
            Download a sample file
          </a>
        </p>
      </div>

      {parsed?.fileProblem && <ErrorNotice message={parsed.fileProblem} />}

      {parsed && !parsed.fileProblem && (
        <div className="grid gap-3 rounded-lg border p-4">
          <p className="flex items-center gap-2 font-medium">
            <FileSpreadsheet className="size-4 text-muted-foreground" aria-hidden="true" />
            {fileName}
          </p>
          <p>{contacts(ready.length)} ready to import</p>
          <ProblemList
            title={`${problems.length} ${problems.length === 1 ? 'row' : 'rows'} will be skipped`}
            lines={problems.map((problem) => `Line ${problem.line}: ${problem.message}`)}
          />
        </div>
      )}

      {failure && <ErrorNotice message={failure} />}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
        {importing && (
          <span className="mr-auto text-muted-foreground" role="status">
            Importing… {sent.toLocaleString('en')} of {ready.length.toLocaleString('en')}
          </span>
        )}
        <Button type="button" variant="outline" onClick={onClose} disabled={importing}>
          Cancel
        </Button>
        {ready.length > 0 && !parsed?.fileProblem && (
          <Button type="button" disabled={importing} onClick={() => void runImport(ready)}>
            {importing ? 'Importing…' : `Import ${contacts(ready.length)}`}
          </Button>
        )}
      </div>
    </div>
  );
}

/** A short list of lines that had a problem, with the rest summed up as "and N more". */
function ProblemList({ title, lines }: { title: string; lines: string[] }) {
  if (lines.length === 0) return null;
  return (
    <div className="grid gap-1.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-950 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100">
      <p className="flex items-center gap-2 font-medium">
        <TriangleAlert className="size-4" aria-hidden="true" />
        {title}
      </p>
      <ul className="grid gap-0.5 text-xs">
        {lines.slice(0, SHOWN_PROBLEMS).map((line) => (
          <li key={line}>{line}</li>
        ))}
        {lines.length > SHOWN_PROBLEMS && <li>and {lines.length - SHOWN_PROBLEMS} more</li>}
      </ul>
    </div>
  );
}
