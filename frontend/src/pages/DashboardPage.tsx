import { Link } from 'react-router';
import { AlarmClock, Check, Droplets, Plus } from 'lucide-react';

import { useDashboard } from '../api/hooks/useDashboard';
import { useCreateLogForPlant, useCreateLogsForPlants, useDeleteLogForPlant } from '../api/hooks/useLogs';
import { useSnoozeReminder, useUnsnoozeReminder } from '../api/hooks/useReminders';
import type { DashboardSummary, ReminderStatus } from '../api/types';
import { useToast } from '../components/Toast';
import { careEventStyle } from '../lib/careEvents';
import { formatDue, formatShortDate, formatToday } from '../lib/dates';
import { isSnoozed, snoozeDays } from '../lib/reminders';

// Rows link to the plant via a "stretched" link (its ::after covers the row)
// and keep their buttons as siblings lifted above it: buttons nested inside a
// link are invalid HTML and make screen readers announce the row as one link.
const STRETCHED_LINK = 'after:absolute after:inset-0 after:rounded-2xl after:content-[""]';

/** "Rosie", "Rosie and Pebble", "Rosie, Pebble and Monsti", "Rosie, Pebble and 3 others". */
function listNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length <= 3) return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return `${names.slice(0, 2).join(', ')} and ${names.length - 2} others`;
}

function dueText(status: ReminderStatus): string {
  if (isSnoozed(status) && status.snoozed_until) return `snoozed until ${formatShortDate(status.snoozed_until)}`;
  if (!status.due_at) return 'never done';
  return formatDue(status.due_at);
}

function ReminderRow({ status }: { status: ReminderStatus }) {
  const createLog = useCreateLogForPlant();
  const deleteLog = useDeleteLogForPlant();
  const snoozeReminder = useSnoozeReminder();
  const unsnoozeReminder = useUnsnoozeReminder();
  const { notify } = useToast();
  const snoozed = isSnoozed(status);
  const event = careEventStyle(status.event_type);
  const ids = { reminderId: status.reminder_id, plantId: status.plant_id };
  const snoozeLabel = `Snooze ${status.event_type} for ${snoozeDays(status)} days`;
  const statusColour = snoozed ? 'text-faint' : status.overdue ? 'font-medium text-overdue' : 'text-muted';

  // Two lines on the left (name, then what and when) and a fixed-size action
  // group on the right, so a long plant name truncates rather than running
  // into the due label on a phone.
  return (
    <li className="relative flex items-center gap-3 rounded-2xl px-2 py-2 hover:bg-sunken sm:px-3">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${event.chip}`}>
        <event.Icon className="h-[1.125rem] w-[1.125rem]" />
      </span>
      <div className="min-w-0 flex-1">
        <Link to={`/plants/${status.plant_id}`} className={`block truncate font-semibold ${STRETCHED_LINK}`}>
          {status.plant_name}
        </Link>
        <p className="truncate text-sm">
          <span className="text-muted">{event.label}</span> <span className={statusColour}>{dueText(status)}</span>
        </p>
      </div>
      <div className="relative z-10 flex shrink-0 items-center gap-1">
        {!snoozed && (
          <button
            type="button"
            title={snoozeLabel}
            aria-label={snoozeLabel}
            className="btn-icon"
            disabled={snoozeReminder.isPending}
            onClick={() =>
              snoozeReminder.mutate(ids, {
                onSuccess: () =>
                  notify(`${status.event_type} snoozed for ${snoozeDays(status)} days`, 'success', {
                    label: 'Undo',
                    onClick: () => unsnoozeReminder.mutate(ids),
                  }),
              })
            }
          >
            <AlarmClock className="h-[1.125rem] w-[1.125rem]" />
          </button>
        )}
        <button
          type="button"
          aria-label={`Done: ${status.event_type} for ${status.plant_name}`}
          className="btn-secondary px-3"
          disabled={createLog.isPending}
          onClick={() =>
            createLog.mutate(
              { plantId: status.plant_id, event_type: status.event_type },
              {
                // The row vanishes on success, so a mis-tap needs a way back.
                onSuccess: (log) =>
                  notify(`${event.label} logged for ${status.plant_name}`, 'success', {
                    label: 'Undo',
                    onClick: () => deleteLog.mutate({ logId: log.id, plantId: status.plant_id }),
                  }),
              },
            )
          }
        >
          <Check className="h-4 w-4" />
          Done
        </button>
      </div>
    </li>
  );
}

function WaterAllButton({ overdue }: { overdue: ReminderStatus[] }) {
  const waterAll = useCreateLogsForPlants();
  const { notify } = useToast();
  // One plant can have several overdue reminders; watering is per plant.
  const plantIds = [...new Set(overdue.filter((s) => s.event_type === 'watering').map((s) => s.plant_id))];
  if (plantIds.length < 2) return null;

  return (
    <button
      type="button"
      className="btn-secondary px-3 py-1.5"
      disabled={waterAll.isPending}
      onClick={() =>
        waterAll.mutate(
          { plantIds, eventType: 'watering' },
          {
            onSuccess: ({ failed, total }) =>
              failed === 0
                ? notify(`Watering logged for ${total} plants`)
                : notify(`Watering logged for ${total - failed} of ${total} plants`, 'error'),
          },
        )
      }
    >
      <Droplets className="h-4 w-4 text-sky-600 dark:text-sky-300" />
      Water all ({plantIds.length})
    </button>
  );
}

/** The one sentence the page exists to say: who needs you today. */
function headline(summary: DashboardSummary): string {
  if (summary.total_plants === 0) return 'Your plants will show up here.';
  const names = [...new Set(summary.overdue.filter((s) => !isSnoozed(s)).map((s) => s.plant_name))];
  if (names.length === 0) return 'Nothing needs care today.';
  return `${listNames(names)} ${names.length === 1 ? 'needs' : 'need'} care.`;
}

/** Supporting lines under the headline; the season part explains schedules that shift on their own. */
function Context({ summary }: { summary: DashboardSummary }) {
  const plants = `${summary.total_plants} ${summary.total_plants === 1 ? 'plant' : 'plants'}`;
  const locations = `${summary.total_locations} ${summary.total_locations === 1 ? 'location' : 'locations'}`;
  const seasonal: string[] = [];
  if (summary.seasonal_adjusted > 0)
    seasonal.push(
      `${summary.seasonal_adjusted} ${summary.seasonal_adjusted === 1 ? 'reminder runs' : 'reminders run'} on the ${summary.season} pace`,
    );
  if (summary.seasonal_paused > 0) seasonal.push(`${summary.seasonal_paused} paused until the growing season`);

  return (
    <p className="mt-4 max-w-2xl text-base text-muted sm:text-lg">
      {plants} in {locations}.
      {seasonal.length > 0 && (
        <>
          {' '}
          <span className="capitalize">{summary.season}</span>: {seasonal.join(', ')}.
        </>
      )}
    </p>
  );
}

function ReminderList({ label, items, empty }: { label: string; items: ReminderStatus[]; empty: string }) {
  if (items.length === 0) return <p className="px-2 text-sm text-muted sm:px-3">{empty}</p>;
  return (
    <ul aria-label={label} className="flex flex-col">
      {items.map((status) => (
        <ReminderRow key={status.reminder_id} status={status} />
      ))}
    </ul>
  );
}

export function DashboardPage() {
  const { data } = useDashboard();

  return (
    <div className="mx-auto max-w-5xl">
      <header className="mb-8 md:mb-10">
        <p className="text-sm font-medium text-fern">{formatToday()}</p>
        <h1 className="font-display mt-2 max-w-4xl text-[2.6rem] text-balance sm:text-6xl">{headline(data)}</h1>
        {data.total_plants === 0 ? (
          <Link to="/plants/new" className="btn-primary mt-6">
            <Plus className="h-4 w-4" />
            Add your first plant
          </Link>
        ) : (
          <Context summary={data} />
        )}
      </header>

      {data.total_plants > 0 && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-6">
          <section className="card p-3 sm:p-4">
            <div className="mb-1 flex min-h-10 flex-wrap items-center justify-between gap-2 px-2 sm:px-3">
              <h2 className="section-title">Overdue</h2>
              <WaterAllButton overdue={data.overdue} />
            </div>
            <ReminderList label="Overdue reminders" items={data.overdue} empty="Nothing overdue." />
          </section>

          <section className="card p-3 sm:p-4">
            <div className="mb-1 flex min-h-10 items-center px-2 sm:px-3">
              <h2 className="section-title">Next 7 days</h2>
            </div>
            <ReminderList label="Upcoming reminders" items={data.upcoming} empty="Nothing due this week." />
          </section>
        </div>
      )}
    </div>
  );
}
