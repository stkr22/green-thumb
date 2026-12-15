// Monthly calendar of reminder due dates. Sourced from the dashboard endpoint
// with a horizon wide enough to cover the displayed month; overdue reminders
// surface on today's cell so they're never invisible.

import { useDeferredValue, useState } from 'react';
import { Link } from 'react-router';
import { ChevronLeft, ChevronRight } from 'lucide-react';

import { useDashboard } from '../api/hooks/useDashboard';
import type { ReminderStatus } from '../api/types';
import { CareEventChip } from '../components/CareEventChip';
import { careEventStyle } from '../lib/careEvents';
import { dateKey, formatDateKey, formatDayHeading, formatDue, formatShortDate, horizonToEndOfMonth } from '../lib/dates';
import { isSnoozed } from '../lib/reminders';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
// More dots than this stop being countable at a glance; the rest become "+n".
const MAX_DOTS = 3;

function statusLabel(status: ReminderStatus): { text: string; className: string } | null {
  if (status.overdue) return { text: status.due_at ? formatDue(status.due_at) : 'never done', className: 'font-medium text-overdue' };
  if (isSnoozed(status) && status.snoozed_until)
    return { text: `snoozed until ${formatShortDate(status.snoozed_until)}`, className: 'text-faint' };
  return null;
}

function monthGrid(year: number, month: number): Date[] {
  const first = new Date(year, month, 1);
  // Monday-based offset of the first day.
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - offset);
  return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
}

export function CalendarPage() {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [selectedKey, setSelectedKey] = useState<string>(dateKey(today));

  // The current month's horizon is awaited by the route loader. Paging to a
  // later month needs a longer one: deferring it keeps the current data on
  // screen while that loads, instead of suspending the whole page.
  const horizonDays = useDeferredValue(horizonToEndOfMonth(year, month));
  const { data } = useDashboard(horizonDays);

  const byDay = new Map<string, ReminderStatus[]>();
  const addTo = (key: string, status: ReminderStatus) => byDay.set(key, [...(byDay.get(key) ?? []), status]);
  for (const status of data.upcoming) {
    if (status.due_at) addTo(dateKey(new Date(status.due_at)), status);
  }
  for (const status of data.overdue) addTo(dateKey(today), status);

  const days = monthGrid(year, month);
  const selected = byDay.get(selectedKey) ?? [];
  const monthLabel = new Date(year, month).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  const shiftMonth = (delta: number) => {
    const next = new Date(year, month + delta);
    setYear(next.getFullYear());
    setMonth(next.getMonth());
  };

  const selectedDay = formatDayHeading(selectedKey);

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Calendar</h1>
        <div className="flex items-center gap-1">
          <button type="button" className="btn-icon" onClick={() => shiftMonth(-1)} aria-label="Previous month">
            <ChevronLeft className="h-5 w-5" />
          </button>
          <span className="w-36 text-center font-semibold">{monthLabel}</span>
          <button type="button" className="btn-icon" onClick={() => shiftMonth(1)} aria-label="Next month">
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="card p-2 sm:p-4">
        <div className="grid grid-cols-7 text-center text-xs font-medium text-muted">
          {WEEKDAYS.map((weekday) => (
            <div key={weekday} className="py-2">
              {weekday}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
          {days.map((day) => {
            const key = dateKey(day);
            const due = byDay.get(key) ?? [];
            const hasOverdue = due.some((status) => status.overdue);
            const inMonth = day.getMonth() === month;
            const isToday = key === dateKey(today);
            const isSelected = key === selectedKey;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedKey(key)}
                aria-pressed={isSelected}
                aria-label={`${formatDateKey(key)}${due.length > 0 ? `, ${due.length} due` : ''}${hasOverdue ? ', overdue' : ''}`}
                className={`flex h-14 flex-col items-center gap-1 rounded-2xl pt-1.5 text-sm transition-colors sm:h-[4.5rem] ${
                  isSelected ? 'bg-fern-soft' : 'hover:bg-sunken'
                } ${inMonth ? 'text-ink' : 'text-faint/60'}`}
              >
                {/* Today wears the leaf; overdue care turns the number red. */}
                <span
                  className={`flex h-7 min-w-7 items-center justify-center px-1 ${
                    isToday ? 'leaf bg-fern font-semibold text-on-fern' : hasOverdue ? 'font-semibold text-overdue' : ''
                  }`}
                >
                  {day.getDate()}
                </span>
                {due.length > 0 && (
                  <span aria-hidden="true" className="flex items-center gap-0.5">
                    {due.slice(0, MAX_DOTS).map((status) => (
                      <span
                        key={status.reminder_id}
                        className={`h-1.5 w-1.5 rounded-full ${careEventStyle(status.event_type).dot} ${
                          isSnoozed(status) ? 'opacity-40' : ''
                        }`}
                      />
                    ))}
                    {due.length > MAX_DOTS && (
                      <span className="text-[0.625rem] leading-none text-muted">+{due.length - MAX_DOTS}</span>
                    )}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <section className="card mt-4 p-3 sm:mt-6 sm:p-4">
        <h2 className="section-title px-2 py-1 sm:px-3">
          Due {/^(today|tomorrow|yesterday)$/.test(selectedDay) ? selectedDay : `on ${selectedDay}`}
        </h2>
        {selected.length === 0 ? (
          <p className="px-2 pb-1 text-sm text-muted sm:px-3">Nothing due on this day.</p>
        ) : (
          <ul className="mt-1 flex flex-col">
            {selected.map((status) => {
              const label = statusLabel(status);
              return (
                <li key={status.reminder_id}>
                  <Link
                    to={`/plants/${status.plant_id}`}
                    className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl px-2 py-2.5 hover:bg-sunken sm:px-3"
                  >
                    <span className="font-semibold">{status.plant_name}</span>
                    <span className="flex items-center gap-2 text-sm">
                      {label && <span className={label.className}>{label.text}</span>}
                      <CareEventChip eventType={status.event_type} />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
