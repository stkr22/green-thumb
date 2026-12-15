import { useState } from 'react';
import { AlarmClock, AlarmClockOff, Check, Pencil, Plus, Trash2, X } from 'lucide-react';

import {
  useCreateReminder,
  useDeleteReminder,
  useReminders,
  useSnoozeReminder,
  useUnsnoozeReminder,
  useUpdateReminder,
} from '../../api/hooks/useReminders';
import type { ReminderStatusRead } from '../../api/types';
import { careEventStyle, DEFAULT_CARE_EVENTS } from '../../lib/careEvents';
import { formatDate, formatDue } from '../../lib/dates';
import { isSnoozed, snoozeDays } from '../../lib/reminders';
import { type MonthWindow, paceLabel, windowLabel } from '../../lib/seasons';
import { CareEventChip } from '../CareEventChip';
import { Field } from '../Field';
import { MonthWindowPicker } from '../MonthWindowPicker';
import { useToast } from '../Toast';

// Matching the quick-action event types exactly is what links a reminder to
// its care logs, so the picker offers them instead of free text (typo-proof);
// "custom" still allows arbitrary event types.
const CUSTOM_EVENT = '__custom__';

/** How often this reminder currently fires, labelled with the season when it differs. */
function ReminderPace({ reminder }: { reminder: ReminderStatusRead }) {
  if (reminder.window_start_month && reminder.window_end_month) {
    return (
      <span className="text-sm text-muted">
        every {reminder.interval_days} days
        <span className="text-faint">
          {' '}
          · in {windowLabel(reminder.window_start_month, reminder.window_end_month)}
        </span>
      </span>
    );
  }
  if (reminder.paused) {
    return <span className="text-sm text-muted">every {reminder.interval_days} days in season</span>;
  }
  const days = snoozeDays(reminder);
  return (
    <span className="text-sm text-muted">
      every {days} days
      {days !== reminder.interval_days && <span className="text-faint"> · {paceLabel(reminder.season)}</span>}
    </span>
  );
}

function ReminderDueLabel({ reminder }: { reminder: ReminderStatusRead }) {
  // "off" rather than "paused": seasonal pausing is a separate, automatic state.
  if (!reminder.enabled) return <span className="text-sm text-faint">off</span>;
  const dueAt = reminder.due_at ?? null;
  if (reminder.paused) {
    return (
      <span className="text-sm text-faint">
        paused for {reminder.season}
        {dueAt && ` · resumes ${formatDate(dueAt)}`}
      </span>
    );
  }
  if (isSnoozed(reminder) && reminder.snoozed_until) {
    return <span className="text-sm text-faint">snoozed until {formatDate(reminder.snoozed_until)}</span>;
  }
  const overdue = !dueAt || new Date(dueAt).getTime() <= Date.now();
  return <span className={`text-sm ${overdue ? 'font-medium text-overdue' : 'text-muted'}`}>{formatDue(dueAt)}</span>;
}

/** A styled checkbox with switch semantics: on/off reads better than a ticked box. */
function Switch({ checked, label, onChange }: { checked: boolean; label: string; onChange: (checked: boolean) => void }) {
  return (
    <label className="relative inline-flex h-10 shrink-0 cursor-pointer items-center px-1" title={checked ? 'On' : 'Off'}>
      <input
        type="checkbox"
        role="switch"
        aria-label={label}
        // Transparent but full-size: the tap lands on the real checkbox.
        className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="pointer-events-none h-6 w-10 rounded-full bg-line-strong transition-colors peer-checked:bg-fern peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-fern" />
      <span className="pointer-events-none absolute left-1.5 h-5 w-5 rounded-full bg-surface shadow transition-transform peer-checked:translate-x-4" />
    </label>
  );
}

/** Inline editor for how often a reminder fires; mounted only while editing, so Cancel just discards. */
function EditReminderForm({ reminder, plantId, onDone }: { reminder: ReminderStatusRead; plantId: string; onDone: () => void }) {
  const updateReminder = useUpdateReminder(plantId);
  const [intervalDays, setIntervalDays] = useState(reminder.interval_days);
  const [monthWindow, setMonthWindow] = useState<MonthWindow | null>(
    reminder.window_start_month && reminder.window_end_month
      ? [reminder.window_start_month, reminder.window_end_month]
      : null,
  );
  const event = careEventStyle(reminder.event_type);

  return (
    <form
      aria-label={`Edit ${reminder.event_type} reminder`}
      className="flex flex-wrap items-end gap-2 py-3"
      onSubmit={(formEvent) => {
        formEvent.preventDefault();
        // Season multipliers are left alone: they scale whatever the base interval is.
        updateReminder.mutate(
          {
            id: reminder.id,
            interval_days: intervalDays,
            schedule_kind: monthWindow ? 'annual_window' : 'interval',
            window_start_month: monthWindow?.[0] ?? null,
            window_end_month: monthWindow?.[1] ?? null,
          },
          { onSuccess: onDone },
        );
      }}
    >
      <div className="flex w-full items-center gap-2 pb-1 sm:w-auto sm:self-center sm:pb-0">
        <CareEventChip eventType={reminder.event_type} />
      </div>
      <Field label="Every (days)" size="sm">
        {(id) => (
          <input
            id={id}
            type="number"
            min={1}
            max={3650}
            required
            className="input-base w-28"
            value={intervalDays}
            onChange={(e) => setIntervalDays(Number(e.target.value))}
          />
        )}
      </Field>
      <MonthWindowPicker
        value={monthWindow}
        onChange={setMonthWindow}
        name={`${event.label} window`}
        startLabel="Only in"
        endLabel="through"
        anyLabel="Any month"
      />
      <div className="flex gap-1">
        <button type="submit" className="btn-primary" disabled={updateReminder.isPending}>
          <Check className="h-4 w-4" />
          Save
        </button>
        <button type="button" aria-label="Cancel editing" className="btn-icon" onClick={onDone}>
          <X className="h-4 w-4" />
        </button>
      </div>
    </form>
  );
}

function ReminderRow({ reminder, plantId }: { reminder: ReminderStatusRead; plantId: string }) {
  const createReminder = useCreateReminder(plantId);
  const updateReminder = useUpdateReminder(plantId);
  const deleteReminder = useDeleteReminder(plantId);
  const snoozeReminder = useSnoozeReminder();
  const unsnoozeReminder = useUnsnoozeReminder();
  const { notify } = useToast();
  const [editing, setEditing] = useState(false);
  // The switch flips on tap rather than after the PATCH and refetch. The
  // requested value only counts while the server still reports the value it
  // was flipped from; once fresh data arrives, the server is the truth again.
  const [requested, setRequested] = useState<{ enabled: boolean; from: boolean } | null>(null);
  const enabledShown = requested && requested.from === reminder.enabled ? requested.enabled : reminder.enabled;
  const ids = { reminderId: reminder.id, plantId };

  if (editing) {
    return (
      <li>
        <EditReminderForm reminder={reminder} plantId={plantId} onDone={() => setEditing(false)} />
      </li>
    );
  }

  return (
    <li className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 ${reminder.enabled ? '' : 'opacity-60'}`}>
      <div className="flex min-w-0 flex-1 basis-60 flex-wrap items-center gap-x-3 gap-y-1">
        <CareEventChip eventType={reminder.event_type} />
        <ReminderPace reminder={reminder} />
        <ReminderDueLabel reminder={reminder} />
      </div>
      <div className="-mr-2 flex items-center">
        <Switch
          checked={enabledShown}
          label={`${reminder.event_type} reminder enabled`}
          onChange={(enabled) => {
            setRequested({ enabled, from: reminder.enabled });
            updateReminder.mutate({ id: reminder.id, enabled }, { onError: () => setRequested(null) });
          }}
        />
        <button
          type="button"
          title="Edit schedule"
          aria-label={`Edit ${reminder.event_type} reminder`}
          className="btn-icon"
          onClick={() => setEditing(true)}
        >
          <Pencil className="h-4 w-4" />
        </button>
        {isSnoozed(reminder) ? (
          <button
            type="button"
            title="Cancel snooze"
            aria-label={`Cancel ${reminder.event_type} snooze`}
            className="btn-icon"
            disabled={unsnoozeReminder.isPending}
            onClick={() => unsnoozeReminder.mutate(ids)}
          >
            <AlarmClockOff className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            title={`Snooze for ${snoozeDays(reminder)} days`}
            aria-label={`Snooze ${reminder.event_type} for ${snoozeDays(reminder)} days`}
            className="btn-icon"
            disabled={snoozeReminder.isPending}
            onClick={() =>
              snoozeReminder.mutate(ids, {
                onSuccess: () =>
                  notify(`${reminder.event_type} snoozed for ${snoozeDays(reminder)} days`, 'success', {
                    label: 'Undo',
                    onClick: () => unsnoozeReminder.mutate(ids),
                  }),
              })
            }
          >
            <AlarmClock className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          title="Delete reminder"
          aria-label={`Delete ${reminder.event_type} reminder`}
          className="btn-icon hover:text-overdue"
          onClick={() =>
            deleteReminder.mutate(reminder.id, {
              onSuccess: () =>
                notify(`${reminder.event_type} reminder deleted`, 'success', {
                  label: 'Undo',
                  onClick: () =>
                    createReminder.mutate({
                      event_type: reminder.event_type,
                      interval_days: reminder.interval_days,
                      enabled: reminder.enabled,
                      // Undo has to restore the schedule too, or the
                      // reminder comes back on a different cadence.
                      season_multipliers: reminder.season_multipliers,
                      schedule_kind: reminder.schedule_kind === 'annual_window' ? 'annual_window' : 'interval',
                      window_start_month: reminder.window_start_month,
                      window_end_month: reminder.window_end_month,
                    }),
                }),
            })
          }
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </li>
  );
}

function AddReminderForm({ plantId }: { plantId: string }) {
  const createReminder = useCreateReminder(plantId);
  const [eventChoice, setEventChoice] = useState('watering');
  const [customEvent, setCustomEvent] = useState('');
  const [intervalDays, setIntervalDays] = useState(7);
  // null means a plain interval; a month pair makes it an annual-window
  // reminder, whose due date waits for those months.
  const [monthWindow, setMonthWindow] = useState<MonthWindow | null>(null);

  return (
    <form
      className="mt-2 flex flex-wrap items-end gap-2 rounded-2xl bg-canvas p-3"
      aria-label="Add reminder"
      onSubmit={(event) => {
        event.preventDefault();
        const eventType = eventChoice === CUSTOM_EVENT ? customEvent.trim() : eventChoice;
        if (!eventType) return;
        createReminder.mutate(
          {
            event_type: eventType,
            interval_days: intervalDays,
            enabled: true,
            schedule_kind: monthWindow ? 'annual_window' : 'interval',
            window_start_month: monthWindow?.[0],
            window_end_month: monthWindow?.[1],
          },
          { onSuccess: () => setCustomEvent('') },
        );
      }}
    >
      <Field label="Event" size="sm">
        {(id) => (
          <select id={id} className="input-base w-36" value={eventChoice} onChange={(e) => setEventChoice(e.target.value)}>
            {DEFAULT_CARE_EVENTS.map(({ eventType, label }) => (
              <option key={eventType} value={eventType}>
                {label}
              </option>
            ))}
            <option value={CUSTOM_EVENT}>Custom…</option>
          </select>
        )}
      </Field>
      {eventChoice === CUSTOM_EVENT && (
        <Field label="Custom event" size="sm">
          {(id) => (
            <input
              id={id}
              className="input-base w-36"
              placeholder="misting"
              value={customEvent}
              onChange={(e) => setCustomEvent(e.target.value)}
            />
          )}
        </Field>
      )}
      <Field label="Every (days)" size="sm">
        {(id) => (
          <input
            id={id}
            type="number"
            min={1}
            max={3650}
            required
            className="input-base w-28"
            value={intervalDays}
            onChange={(e) => setIntervalDays(Number(e.target.value))}
          />
        )}
      </Field>
      <MonthWindowPicker
        value={monthWindow}
        onChange={setMonthWindow}
        name="Window"
        startLabel="Only in"
        endLabel="through"
        anyLabel="Any month"
      />
      <button type="submit" className="btn-primary" disabled={createReminder.isPending}>
        <Plus className="h-4 w-4" />
        Add reminder
      </button>
    </form>
  );
}

export function RemindersSection({ plantId }: { plantId: string }) {
  const { data: reminders = [] } = useReminders(plantId);

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="reminders-heading">
      <h2 id="reminders-heading" className="section-title mb-2">
        Reminders
      </h2>
      {reminders.length === 0 ? (
        <p className="mb-3 text-sm text-muted">No reminders yet. Add one below to be told when care is due.</p>
      ) : (
        <ul className="mb-2 divide-y divide-line" aria-label="Reminders">
          {reminders.map((reminder) => (
            <ReminderRow key={reminder.id} reminder={reminder} plantId={plantId} />
          ))}
        </ul>
      )}
      <AddReminderForm plantId={plantId} />
    </section>
  );
}
