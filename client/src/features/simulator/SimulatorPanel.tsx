import { useQueryClient } from '@tanstack/react-query';
import { Play, RefreshCw, RotateCcw, Tags, Users, X } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import * as api from '../../api/contacts';
import { useTags } from '../../api/queries';
import type { Contact } from '../../api/types';
import {
  resetSimulator,
  setSimulator,
  SIMULATOR_DEMO,
  useSimulator,
} from '../../lib/simulatorSettings';
import { cn } from '../../lib/utils';
import { runSaves, type LogEntry, type Outcome } from './simulate';
import { oneTeammateEdit } from './useTeammates';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

const DOT: Record<LogEntry['kind'], string> = {
  info: 'bg-muted-foreground/40',
  saved: 'bg-success',
  conflict: 'bg-amber-500',
  failed: 'bg-destructive',
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The simulator's own saves skip the simulated network and the conflict dial. */
const updateRaw: typeof api.updateContact = (id, version, changes) =>
  api.updateContact(id, version, changes, { raw: true });

const HEADING = 'text-xs font-medium tracking-wide text-muted-foreground uppercase';

/** A labelled slider. `format` turns the number into the text shown in the label. */
function Dial(props: {
  id: string;
  label: string;
  value: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="grid gap-1">
      <Label htmlFor={props.id} className="font-normal">
        {props.label}
      </Label>
      <input
        id={props.id}
        type="range"
        min={0}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(event) => props.onChange(Number(event.target.value))}
        className="w-full accent-primary"
      />
    </div>
  );
}

function Toggle(props: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <div className="flex items-start gap-2">
      <Checkbox
        id={props.id}
        className="mt-0.5"
        checked={props.checked}
        onCheckedChange={(checked) => props.onChange(checked === true)}
      />
      <Label htmlFor={props.id} className="leading-snug font-normal">
        {props.label}
      </Label>
    </div>
  );
}

/**
 * The simulator panel. Three parts: a bad network, teammates editing in the background,
 * and several users saving the same contact at once. Nothing here is faked on screen:
 * the dials change how real requests behave, and teammates make real saves.
 */
export function SimulatorPanel({ contact }: { contact: Contact | null }) {
  const settings = useSimulator();
  const queryClient = useQueryClient();
  const percent = (value: number) => `${Math.round(value * 100)}%`;

  return (
    <div>
      <div className="flex items-center justify-between gap-2 p-4 pb-3">
        <h2 className="font-semibold">Simulator</h2>
        <Popover.Close asChild>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Close the simulator">
            <X aria-hidden="true" />
          </Button>
        </Popover.Close>
      </div>

      <section className="grid gap-3 border-t p-4" aria-label="Network">
        <h3 className={HEADING}>Network</h3>
        <Dial
          id="sim-fail"
          label={`Failed requests: ${percent(settings.failRate)}`}
          value={settings.failRate}
          max={1}
          step={0.05}
          onChange={(failRate) => setSimulator({ failRate })}
        />
        <div className="flex items-center gap-2">
          <Label htmlFor="sim-fail-type" className="font-normal">
            Failure type
          </Label>
          <NativeSelect
            id="sim-fail-type"
            size="sm"
            value={settings.failType}
            onChange={(event) =>
              setSimulator({ failType: event.target.value as typeof settings.failType })
            }
          >
            <NativeSelectOption value="mixed">Mixed</NativeSelectOption>
            <NativeSelectOption value="network">Network drops</NativeSelectOption>
            <NativeSelectOption value="server">Server errors</NativeSelectOption>
          </NativeSelect>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Label htmlFor="sim-latency-min" className="font-normal">
            Delay from
          </Label>
          <Input
            id="sim-latency-min"
            type="number"
            min={0}
            step={100}
            className="h-8 w-20"
            value={settings.latencyMin}
            onChange={(event) => setSimulator({ latencyMin: Number(event.target.value) })}
          />
          <Label htmlFor="sim-latency-max" className="font-normal">
            to
          </Label>
          <Input
            id="sim-latency-max"
            type="number"
            min={0}
            step={100}
            className="h-8 w-20"
            value={settings.latencyMax}
            onChange={(event) => setSimulator({ latencyMax: Number(event.target.value) })}
          />
          <span className="text-muted-foreground">ms</span>
        </div>
        <Toggle
          id="sim-offline"
          label="Offline (every request fails; teammates' updates wait)"
          checked={settings.offline}
          onChange={(offline) => setSimulator({ offline })}
        />
      </section>

      <section className="grid gap-3 border-t p-4" aria-label="Teammates">
        <h3 className={HEADING}>Teammates</h3>
        <Dial
          id="sim-rate"
          label={`Edits per second: ${settings.editsPerSecond}`}
          value={settings.editsPerSecond}
          max={10}
          step={1}
          onChange={(editsPerSecond) => setSimulator({ editsPerSecond })}
        />
        <Toggle
          id="sim-paused"
          label="Paused"
          checked={settings.paused}
          onChange={(paused) => setSimulator({ paused })}
        />
        <Toggle
          id="sim-visible"
          label="Edit the contacts on screen"
          checked={settings.onScreenOnly}
          onChange={(onScreenOnly) => setSimulator({ onScreenOnly })}
        />
        <Dial
          id="sim-conflict"
          label={`Conflicts (a teammate edits a contact just before my save lands): ${percent(settings.conflictRate)}`}
          value={settings.conflictRate}
          max={1}
          step={0.1}
          onChange={(conflictRate) => setSimulator({ conflictRate })}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="justify-self-start"
          onClick={() => void oneTeammateEdit(queryClient, settings.onScreenOnly)}
        >
          One teammate edit now
        </Button>
        <div className="flex gap-2">
          <Button type="button" size="sm" onClick={() => setSimulator(SIMULATOR_DEMO)}>
            Demo settings
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={resetSimulator}>
            Reset
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Teammates are pretend, but their edits are real saves, so they stay in the data.
        </p>
      </section>

      {contact ? (
        <SameContactSection contact={contact} />
      ) : (
        <section className="grid gap-1 border-t p-4" aria-label="Same contact, several users">
          <h3 className={HEADING}>Same contact, several users</h3>
          <p className="text-muted-foreground">
            This part needs a contact. Open the contact list or a profile, and it will use the one
            on screen.
          </p>
        </section>
      )}
    </div>
  );
}

/**
 * Several pretend users open the same contact and change it at the same moment. The
 * users are pretend, but every save is a real request to the real server, so this shows
 * what the server actually does, and the list behind the panel updates as each save lands.
 */
function SameContactSection({ contact }: { contact: Contact }) {
  const queryClient = useQueryClient();
  const tags = useTags();
  const [userCount, setUserCount] = useState(2);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [running, setRunning] = useState(false);
  // What the contact looked like when the panel opened, for "Put the contact back".
  const [original] = useState(contact);

  const name = `${contact.firstName} ${contact.lastName}`;
  /**
   * The pretend users. The time is part of what each one types, so every run writes
   * something new: a save that changes nothing is not a real edit and would not show a conflict.
   */
  const makeUsers = () => {
    const time = new Date().toLocaleTimeString('en-GB');
    return LETTERS.slice(0, userCount).map((letter) => ({
      name: `User ${letter}`,
      value: `Edited by User ${letter} at ${time}`,
    }));
  };
  const saved = outcomes.filter((outcome) => outcome.status === 'saved').length;
  const refused = outcomes.filter((outcome) => outcome.status === 'conflict');
  const addLog = (entry: LogEntry) => setLog((entries) => [...entries, entry]);

  /** Reloads the list and the profile, so the page shows what the server has now. */
  const refreshPage = () => {
    void queryClient.invalidateQueries({ queryKey: ['contacts'] });
    void queryClient.invalidateQueries({ queryKey: ['tags'] });
  };

  /** Runs one scenario from a clean slate, showing the log as it happens. */
  async function run(scenario: () => Promise<Outcome[]>) {
    setRunning(true);
    setOutcomes([]);
    setLog([]);
    try {
      setOutcomes(await scenario());
    } finally {
      setRunning(false);
      refreshPage();
    }
  }

  const saveAll = (mode: 'together' | 'sequence') =>
    run(() => runSaves({ contact, users: makeUsers(), mode, update: updateRaw, onLog: addLog }));

  /** Every user adds a different tag at the same instant. Tags have no version to clash on. */
  function addTagsTogether() {
    const users = makeUsers();
    const names = users.map((_user, index) => tags.data?.[index]?.name ?? `Sim ${LETTERS[index]}`);
    return run(async () => {
      const startedAt = performance.now();
      const at = () => Math.round(performance.now() - startedAt);
      return Promise.all(
        users.map(async (user, index): Promise<Outcome> => {
          const tagName = names[index]!;
          const value = `Tag "${tagName}"`;
          addLog({ at: at(), text: `${user.name} adds the tag "${tagName}"`, kind: 'info' });
          const sentAt = performance.now();
          try {
            await api.addTag(contact.id, tagName);
            addLog({ at: at(), text: `${user.name}: saved. ${value} is on`, kind: 'saved' });
            const ms = Math.round(performance.now() - sentAt);
            return { user: user.name, value, status: 'saved', ms };
          } catch (error) {
            const message = error instanceof Error ? error.message : 'Unknown error';
            addLog({ at: at(), text: `${user.name}: failed. ${message}`, kind: 'failed' });
            return { user: user.name, value, status: 'failed', message, ms: 0 };
          }
        }),
      );
    });
  }

  /**
   * What the real edit form does after a conflict, for every refused user in turn:
   * load the latest version, keep what they typed, save again. A short pause between
   * users lets you see each save arrive in the list.
   */
  async function resolveRefused() {
    setRunning(true);
    try {
      for (const [index, outcome] of refused.entries()) {
        if (index > 0) await wait(700);
        const latest = await api.getContact(contact.id);
        const [retried] = await runSaves({
          contact: latest,
          users: [{ name: outcome.user, value: outcome.value }],
          mode: 'sequence',
          update: updateRaw,
          onLog: (entry) =>
            addLog({
              ...entry,
              text: entry.text.replace('saves company', 'reloads, then saves company'),
            }),
        });
        setOutcomes((all) => all.map((item) => (item.user === outcome.user ? retried! : item)));
        refreshPage();
      }
    } finally {
      setRunning(false);
      refreshPage();
    }
  }

  /** Sets the company back and removes the tags the simulator added. */
  async function putBack() {
    setRunning(true);
    try {
      const latest = await api.getContact(contact.id);
      if (latest.company !== original.company) {
        await updateRaw(contact.id, latest.version, { company: original.company });
      }
      const hadBefore = new Set(original.tags.map((tag) => tag.id));
      for (const tag of latest.tags) {
        if (!hadBefore.has(tag.id)) await api.removeTag(contact.id, tag.id);
      }
      setOutcomes([]);
      setLog([]);
    } finally {
      setRunning(false);
      refreshPage();
    }
  }

  return (
    <section className="grid gap-3 border-t p-4" aria-label="Same contact, several users">
      <div className="grid gap-1">
        <div className="flex items-center justify-between gap-2">
          <h3 className={HEADING}>Same contact, several users</h3>
          {/* The number every save is checked against. It goes up by one with each saved edit. */}
          <Badge variant="secondary">Version {contact.version}</Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          Pretend users change <span className="font-medium text-foreground">{name}</span> at the
          same moment, with real requests. Watch that row in the list while it runs. Tick another
          row to simulate on it instead.
        </p>
      </div>

      <div className="grid gap-2">
        <div className="flex items-center gap-2">
          <Label htmlFor="user-count" className="text-xs font-normal text-muted-foreground">
            Users editing at once
          </Label>
          <NativeSelect
            id="user-count"
            size="sm"
            value={userCount}
            onChange={(event) => setUserCount(Number(event.target.value))}
          >
            {[2, 3, 4, 5, 6].map((count) => (
              <NativeSelectOption key={count} value={count}>
                {count}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <Button type="button" size="sm" disabled={running} onClick={() => void saveAll('together')}>
          <Play aria-hidden="true" />
          Save all at the same time
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={running}
            onClick={() => void saveAll('sequence')}
          >
            <Users aria-hidden="true" />
            Save one after another
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={running}
            onClick={() => void addTagsTogether()}
            aria-label="Add a tag each, at the same time"
          >
            <Tags aria-hidden="true" />
            Add a tag each
          </Button>
        </div>
      </div>

      {outcomes.length > 0 && (
        <section className="grid gap-2" aria-label="Result">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-medium">What happened</h3>
            <p className="text-muted-foreground" role="status">
              {saved} saved, {refused.length} refused
            </p>
          </div>
          <ul className="grid gap-1.5">
            {outcomes.map((outcome) => (
              <li
                key={outcome.user}
                className={cn(
                  'rounded-lg border px-3 py-2',
                  outcome.status === 'saved' && 'border-success/40 bg-success/5',
                  outcome.status === 'conflict' &&
                    'border-amber-300 bg-amber-50 dark:border-amber-400/30 dark:bg-amber-400/10',
                  outcome.status === 'failed' && 'border-destructive/40 bg-destructive/5',
                )}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium">{outcome.user}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {outcome.ms} ms
                  </span>
                </div>
                {outcome.status === 'saved' && (
                  <p className="text-success">
                    Saved{outcome.version ? ` as version ${outcome.version}` : ''}
                  </p>
                )}
                {outcome.status === 'conflict' && (
                  <p>
                    Refused. The contact was already at version {outcome.version} ("
                    {outcome.currentValue}"), so nothing was overwritten.
                  </p>
                )}
                {outcome.status === 'failed' && (
                  <p className="text-destructive">Failed. {outcome.message}</p>
                )}
              </li>
            ))}
          </ul>
          {refused.length > 0 && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={running}
                onClick={() => void resolveRefused()}
              >
                <RefreshCw aria-hidden="true" />
                Let the refused users reload and save
              </Button>
              {/* The same story in plain words, for whoever is watching. */}
              <p className="text-xs text-muted-foreground">
                Why: every user said "my edit is based on version {contact.version - 1 || 1}". The
                server handles saves to one contact one at a time. The first one matched, was saved,
                and moved the contact to the next version. The others no longer matched, so they
                were refused and told what the contact looks like now.
              </p>
            </>
          )}
        </section>
      )}

      {log.length > 0 && (
        <section className="grid gap-2" aria-label="Timeline">
          <h3 className="font-medium">Step by step</h3>
          <ol className="grid gap-1.5 text-xs" aria-live="polite">
            {log.map((entry, index) => (
              <li
                key={index}
                className="grid grid-cols-[3.25rem_0.375rem_minmax(0,1fr)] items-baseline gap-2"
              >
                <span className="text-right text-muted-foreground tabular-nums">
                  +{entry.at} ms
                </span>
                <span className={cn('size-1.5 rounded-full', DOT[entry.kind])} aria-hidden="true" />
                <span>{entry.text}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="justify-self-start"
        disabled={running}
        onClick={() => void putBack()}
      >
        <RotateCcw aria-hidden="true" />
        Put the contact back
      </Button>
    </section>
  );
}
