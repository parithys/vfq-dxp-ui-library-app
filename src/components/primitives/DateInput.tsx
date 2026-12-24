import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ChangeEvent, ComponentProps, FocusEvent, KeyboardEvent, ReactNode } from 'react';
import { Button } from '../ui/button';
import { Icon } from './Icon';
import { Input } from './Input';
import { Select } from './Select';
import { CALENDAR_ICON, CHEVRON_LEFT, CHEVRON_RIGHT, CLEAR_ICON, CLOCK_ICON } from '../../assets/icons';
import { popoverSide, visibleBand, type PopoverSide } from '../../lib/popoverPlacement';
import {
  MONTH_NAMES, WEEKDAY_NAMES, addDays, addMonths, displayDate, inRange, monthGrid, parseDmy, parseIso, tidyDmy, toDmy, toIso, compareYmd,
  type YmdParts,
} from '../../lib/dateField';

// The app's date field: the date is typed (DD/MM/YYYY) or picked from the calendar opened by the icon at the field's right edge. Every date the agent
// enters uses it, so entering by hand and picking from a calendar are always both there, on every device.
//
// The value is stored either as the typed text ('dmy', the default: what is typed is what is stored, tidied on blur) or as an ISO date ('iso': the field
// stores YYYY-MM-DD, or '' while what is typed is not yet a date). Either way `onChange` receives an event whose target.value is the stored value, so a
// call site reads it as it read a text field or a native date input.

type InputProps = ComponentProps<typeof Input>;

export interface DateInputProps extends Omit<InputProps, 'value' | 'onChange' | 'type' | 'min' | 'max' | 'defaultValue' | 'inputMode' | 'maxLength' | 'trailingAddon'> {
  value: string;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
  /** How the value is stored: the typed DD/MM/YYYY text, or an ISO date. */
  format?: 'dmy' | 'iso';
  /** The earliest and latest date the calendar offers (and a typed date must fall between), as the field stores them. */
  min?: string;
  max?: string;
  /** Dates the calendar switches off (and a typed one is refused) inside the range, given as the field stores them, e.g. weekends or holidays. */
  isDateDisabled?: (date: string) => boolean;
  /** Leave the days outside min / max out of the calendar altogether (blank cells, and the month arrows stop at the range) instead of showing them switched off: for a booking date, where a past day is never shown. Default: shown, disabled. */
  hideOutOfRange?: boolean;
  /** Whether a filled, editable field offers a clear button. Default: yes unless the field is required (a required date is replaced, not emptied). */
  clearable?: boolean;
}

const MIN_YEAR = 1900;
const YEARS_AHEAD = 30;
const synth = (value: string) => ({ target: { value } }) as ChangeEvent<HTMLInputElement>;
const todayParts = (): YmdParts => {
  const t = new Date();
  return { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate() };
};
const bound = (stored: string | undefined, format: 'dmy' | 'iso') => (format === 'iso' ? parseIso(stored) : parseDmy(stored));
const sameDay = (a: YmdParts, b?: YmdParts) => Boolean(b) && compareYmd(a, b as YmdParts) === 0;
const label = (d: YmdParts) => `${d.d} ${MONTH_NAMES[d.m - 1]} ${d.y}`;

/** The month grid under the field: month and year choosers, the days (arrow keys move by day and week, Page Up / Down by month), and the days outside the range switched off. */
function Calendar({ selected, min, max, isDisabled, hideOutOfRange, onPick, onClose, aside, title, footer }: { selected?: YmdParts; min?: YmdParts; max?: YmdParts; isDisabled?: (d: YmdParts) => boolean; hideOutOfRange?: boolean; onPick: (d: YmdParts) => void; onClose: () => void; aside?: ReactNode; title?: ReactNode; footer?: ReactNode }) {
  const today = todayParts();
  // Below the field when the calendar fits there, else above it (else the roomier side): measured against what can be seen - the viewport, a
  // scrolling container or drawer that clips it, and the action bar fixed over the bottom of the page. Decided before the first paint, so it
  // never flashes in the wrong place, and again if the window is resized while it is open.
  const panel = useRef<HTMLDivElement>(null);
  const [side, setSide] = useState<PopoverSide>('below');
  // Right edges line up with the field's; a panel wider than the room to the field's left lines up with its left edge instead.
  const [fromStart, setFromStart] = useState(false);
  useLayoutEffect(() => {
    const place = () => {
      const el = panel.current;
      const field = el?.parentElement;
      if (!el || !field) return;
      const band = visibleBand(field);
      const r = field.getBoundingClientRect();
      setFromStart(r.right - el.offsetWidth < 8);
      setSide(popoverSide({ above: r.top - band.top, below: band.bottom - r.bottom }, el.offsetHeight + 8));
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, []);
  const [focus, setFocus] = useState<YmdParts>(selected ?? (inRange(today, min, max) ? today : min ?? max ?? today));
  const moved = useRef(false);
  const dayRefs = useRef(new Map<string, HTMLButtonElement>());
  const keyOf = (d: YmdParts) => `${d.y}-${d.m}-${d.d}`;

  useEffect(() => {
    if (moved.current) dayRefs.current.get(keyOf(focus))?.focus();
  }, [focus]);

  // With the out-of-range days hidden, the calendar never moves to a month wholly outside the range.
  const monthKey = (d: YmdParts) => d.y * 12 + d.m;
  const monthOutside = (d: YmdParts) => Boolean(hideOutOfRange && ((min && monthKey(d) < monthKey(min)) || (max && monthKey(d) > monthKey(max))));
  const go = (next: YmdParts) => {
    if (monthOutside(next)) return;
    moved.current = true;
    setFocus(next);
  };
  const onKey = (e: KeyboardEvent) => {
    const step: Record<string, () => YmdParts> = {
      ArrowLeft: () => addDays(focus, -1),
      ArrowRight: () => addDays(focus, 1),
      ArrowUp: () => addDays(focus, -7),
      ArrowDown: () => addDays(focus, 7),
      PageUp: () => addMonths(focus, -1),
      PageDown: () => addMonths(focus, 1),
    };
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    } else if (step[e.key]) {
      e.preventDefault();
      go(step[e.key]());
    }
  };

  const firstYear = Math.min(min?.y ?? MIN_YEAR, focus.y);
  const lastYear = Math.max(max?.y ?? today.y + YEARS_AHEAD, focus.y);
  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, i) => String(firstYear + i));
  const cells = monthGrid(focus.y, focus.m);

  return (
    <div ref={panel} className={`date-panel ${side === 'above' ? 'date-panel-above' : ''} ${aside ? 'date-panel-with-time' : ''} ${fromStart ? 'date-panel-start' : ''}`} data-side={side} role="dialog" aria-label="Choose date" onKeyDown={onKey}>
      <div className="stack gap-3">
      <div className="date-panel-top">
      <div className="min-w-64 flex-1">
      {title}
      <div className="row-between gap-1 mb-2">
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Previous month" disabled={monthOutside(addMonths(focus, -1))} onClick={() => go(addMonths(focus, -1))}>
          <Icon path={CHEVRON_LEFT} className="size-4" />
        </Button>
        <div className="row gap-1">
          <Select aria-label="Month" options={MONTH_NAMES.map((n, i) => ({ value: String(i + 1), label: n }))} value={String(focus.m)} onChange={(e) => go({ ...focus, d: 1, m: Number(e.target.value) })} />
          <Select aria-label="Year" options={years.map((y) => ({ value: y, label: y }))} value={String(focus.y)} onChange={(e) => go({ ...focus, d: 1, y: Number(e.target.value) })} />
        </div>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Next month" disabled={monthOutside(addMonths(focus, 1))} onClick={() => go(addMonths(focus, 1))}>
          <Icon path={CHEVRON_RIGHT} className="size-4" />
        </Button>
      </div>
      <div className="date-grid" role="grid" aria-label={`${MONTH_NAMES[focus.m - 1]} ${focus.y}`}>
        {WEEKDAY_NAMES.map((n) => (
          <span key={n} role="columnheader" className="date-weekday">{n}</span>
        ))}
        {cells.map((d) => {
          const inMonth = d.m === focus.m;
          // A day outside the range is left blank (the grid keeps its shape) when out-of-range days are hidden.
          if (hideOutOfRange && !inRange(d, min, max)) return <span key={keyOf(d)} aria-hidden="true" className="date-day" />;
          const allowed = inRange(d, min, max) && !isDisabled?.(d);
          const chosen = sameDay(d, selected);
          return (
            <button
              key={keyOf(d)}
              ref={(el) => {
                if (el) dayRefs.current.set(keyOf(d), el);
                else dayRefs.current.delete(keyOf(d));
              }}
              type="button"
              role="gridcell"
              disabled={!allowed}
              aria-selected={chosen}
              aria-current={sameDay(d, today) ? 'date' : undefined}
              aria-label={label(d)}
              tabIndex={sameDay(d, focus) ? 0 : -1}
              onClick={() => onPick(d)}
              className={`date-day ${chosen ? 'date-day-chosen' : inMonth ? '' : 'date-day-outside'} ${sameDay(d, today) && !chosen ? 'date-day-today' : ''}`}
            >
              {d.d}
            </button>
          );
        })}
      </div>
      {aside && (
        <div className="date-legend">
          <span className="row gap-1"><span className="date-legend-chosen" />Selected</span>
          <span className="row gap-1"><span className="date-legend-today" />Today</span>
          <span className="row gap-1"><span className="date-legend-outside" />Other month</span>
        </div>
      )}
      </div>
      {aside}
      </div>
      {footer}
      </div>
    </div>
  );
}

export const DATE_WATERMARK = 'DD/MM/YYYY';

export function DateInput({ value, onChange, format = 'dmy', min, max, isDateDisabled, hideOutOfRange, clearable, onBlur, disabled, readOnly, required, error, id, ...rest }: DateInputProps) {
  const autoId = useId();
  const inputId = id ?? `date-${autoId}`;
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState(() => displayDate(value, format));
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [touched, setTouched] = useState(false);
  const minDate = bound(min, format);
  const maxDate = bound(max, format);

  // An ISO field keeps what is being typed while it still agrees with the stored value; once the stored value is changed from outside (the calendar, a
  // reset, a draft restored) the field shows that value instead.
  const typedDate = parseDmy(tidyDmy(typed));
  const agrees = (typedDate ? toIso(typedDate) : '') === (value ?? '');
  const shown = format === 'dmy' ? value : agrees ? typed : displayDate(value, 'iso');
  const selected = format === 'dmy' ? parseDmy(tidyDmy(value)) : parseIso(value);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);

  const typeIn = (e: ChangeEvent<HTMLInputElement>) => {
    const text = e.target.value.replace(/[^\d/.\-\s]/g, '');
    if (format === 'dmy') return onChange(synth(text));
    setTyped(text);
    const parsed = parseDmy(tidyDmy(text));
    onChange(synth(parsed ? toIso(parsed) : ''));
  };
  const leave = (e: FocusEvent<HTMLInputElement>) => {
    setTouched(true);
    if (onBlur) onBlur(e);
    else if (format === 'dmy') {
      const tidy = tidyDmy(e.target.value);
      if (tidy !== e.target.value) onChange(synth(tidy));
    }
    if (format === 'iso') setTyped(tidyDmy(typed));
  };
  const pick = (d: YmdParts) => {
    setTyped(toDmy(d));
    onChange(synth(format === 'iso' ? toIso(d) : toDmy(d)));
    setOpen(false);
    trigger.current?.focus();
  };
  const clear = () => {
    setTyped('');
    onChange(synth(''));
    field.current?.focus();
  };
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  // The field's own message, for a caller that passes none: a required date left empty, text that is not a date, a date outside the range or switched off.
  const stored = (d: YmdParts) => (format === 'iso' ? toIso(d) : toDmy(d));
  const entered = parseDmy(tidyDmy(shown));
  const problem = ((): string | undefined => {
    if (disabled || readOnly) return undefined;
    if (!shown.trim()) return required && touched ? 'Enter the date.' : undefined;
    if (!entered) return touched || shown.length >= 10 ? 'Enter a valid date.' : undefined;
    if (minDate && compareYmd(entered, minDate) < 0) return `Enter a date on or after ${toDmy(minDate)}.`;
    if (maxDate && compareYmd(entered, maxDate) > 0) return `Enter a date on or before ${toDmy(maxDate)}.`;
    if (isDateDisabled?.(stored(entered))) return 'This date is not available.';
    return undefined;
  })();
  const canClear = (clearable ?? !required) && !disabled && !readOnly && shown !== '';

  const picker = (
    <span className="row gap-1">
      {canClear && (
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Clear date" onClick={clear}>
          <Icon path={CLEAR_ICON} className="size-4" />
        </Button>
      )}
    <Button
      ref={trigger}
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label="Choose date"
      aria-haspopup="dialog"
      aria-expanded={open}
      disabled={disabled || readOnly}
      onClick={() => setOpen((o) => !o)}
    >
      <Icon path={CALENDAR_ICON} className="size-5" />
    </Button>
    </span>
  );

  return (
    <div ref={wrap} className="relative">
      <Input
        {...rest}
        ref={field}
        id={inputId}
        value={shown}
        required={required}
        error={error ?? problem}
        watermark={DATE_WATERMARK}
        inputMode="numeric"
        maxLength={10}
        disabled={disabled}
        readOnly={readOnly}
        onChange={typeIn}
        onBlur={leave}
        trailingAddon={picker}
      />
      {open && <Calendar selected={selected} min={minDate} max={maxDate} isDisabled={isDateDisabled ? (d) => isDateDisabled(stored(d)) : undefined} hideOutOfRange={hideOutOfRange} onPick={pick} onClose={close} />}
    </div>
  );
}

export const DATE_TIME_WATERMARK = 'DD/MM/YYYY HH:mm';

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;
/** Splits typed or stored text into its date and time parts: "23/12/2026 14:30" or "2026-12-23 14:30". */
const splitStamp = (text: string): [string, string] => {
  const [date = '', time = ''] = text.trim().split(/\s+/);
  return [date, time];
};

const to12h = (time: string) => {
  const h = Number(time.slice(0, 2));
  return `${String(h % 12 === 0 ? 12 : h % 12).padStart(2, '0')}:${time.slice(3)} ${h >= 12 ? 'PM' : 'AM'}`;
};
const HOURS_12 = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));

/** The time chosen beside the calendar, hour (1-12), minute and AM/PM. The value is always 24-hour "HH:mm". */
function TimeColumns({ time, step, onChange }: { time: string; step: number; onChange: (time: string) => void }) {
  const valid = TIME_PATTERN.test(time);
  const h24 = valid ? Number(time.slice(0, 2)) : undefined;
  const minute = valid ? time.slice(3) : undefined;
  const hour12 = h24 === undefined ? undefined : String(h24 % 12 === 0 ? 12 : h24 % 12).padStart(2, '0');
  const period = h24 === undefined ? undefined : h24 >= 12 ? 'PM' : 'AM';
  const minutes = Array.from({ length: Math.ceil(60 / step) }, (_, i) => String(i * step).padStart(2, '0'));
  if (minute && !minutes.includes(minute)) {
    minutes.push(minute);
    minutes.sort();
  }
  // Until all three are chosen, the ones not yet chosen start at 12, 00 and AM.
  const compose = (h: string, m: string, p: string) => {
    const base = Number(h) % 12;
    return `${String(p === 'PM' ? base + 12 : base).padStart(2, '0')}:${m}`;
  };
  const column = (label: string, items: string[], current: string | undefined, pick: (v: string) => void) => (
    <div className="time-column" role="listbox" aria-label={label}>
      <span className="date-weekday">{label}</span>
      {items.map((v) => (
        <button key={v} type="button" role="option" aria-selected={v === current} className={`time-option ${v === current ? 'date-day-chosen' : ''}`} onClick={() => pick(v)}>
          {v}
        </button>
      ))}
    </div>
  );
  return (
    <div className="time-panel">
      <div className="date-panel-title">
        <Icon path={CLOCK_ICON} className="size-5 text-[var(--field-card-selected)]" />
        Select time
      </div>
      <div className="time-columns">
        {column('Hour', HOURS_12, hour12, (h) => onChange(compose(h, minute ?? '00', period ?? 'AM')))}
        {column('Min', minutes, minute, (m) => onChange(compose(hour12 ?? '12', m, period ?? 'AM')))}
        {column('AM/PM', ['AM', 'PM'], period, (p) => onChange(compose(hour12 ?? '12', minute ?? '00', p)))}
      </div>
    </div>
  );
}

export interface DateTimeInputProps extends Omit<DateInputProps, 'value' | 'onChange' | 'format' | 'maxLength' | 'watermark'> {
  /** The date and time as "YYYY-MM-DD HH:mm" (24-hour), or '' while what is typed is not yet a complete date and time. */
  value: string;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
  /** Minutes between the minutes the calendar's minute column offers. Any minute can still be typed. Default 15. */
  minuteStep?: number;
}

/**
 * One field for a date and a time: typed as DD/MM/YYYY HH:mm (24-hour), or picked from the calendar opened by the icon, which carries hour, minute and AM/PM columns beside the
 * calendar. It replaces a date field with a separate time select wherever both are needed. `onChange` receives an event whose target.value is
 * "YYYY-MM-DD HH:mm", or '' until both parts are valid. The time is mandatory: Apply stays disabled until a date and a time are both chosen.
 */
export function DateTimeInput({ value, onChange, min, max, isDateDisabled, hideOutOfRange, clearable, minuteStep = 15, onBlur, disabled, readOnly, required, error, id, ...rest }: DateTimeInputProps) {
  const autoId = useId();
  const inputId = id ?? `datetime-${autoId}`;
  const [open, setOpen] = useState(false);
  const [touched, setTouched] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const minDate = parseIso(min);
  const maxDate = parseIso(max);

  const display = (stored: string) => {
    const [d, t] = splitStamp(stored);
    const date = parseIso(d);
    return date ? `${toDmy(date)}${t ? ` ${t}` : ''}` : '';
  };
  const [typed, setTyped] = useState(() => display(value));
  // What is chosen in the panel is held here and written to the field only by Apply; Cancel (or Escape, or a click away) leaves the field as it was.
  const [pending, setPending] = useState<{ date?: YmdParts; time: string }>({ time: '' });

  const [typedDay, typedTime] = splitStamp(typed);
  const typedDate = parseDmy(tidyDmy(typedDay));
  const typedStamp = typedDate && TIME_PATTERN.test(typedTime) ? `${toIso(typedDate)} ${typedTime}` : '';
  // What is typed is kept while it agrees with the stored value; a value changed from outside (a reset, a restored draft) is shown instead.
  const shown = typedStamp === (value ?? '') ? typed : display(value);
  const [shownDay, shownTime] = splitStamp(shown);
  const entered = parseDmy(tidyDmy(shownDay));

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);

  const commit = (text: string) => {
    setTyped(text);
    const [d, t] = splitStamp(text);
    const date = parseDmy(tidyDmy(d));
    onChange(synth(date && TIME_PATTERN.test(t) ? `${toIso(date)} ${t}` : ''));
  };
  const typeIn = (e: ChangeEvent<HTMLInputElement>) => commit(e.target.value.replace(/[^\d/.\-:\s]/g, ''));
  const leave = (e: FocusEvent<HTMLInputElement>) => {
    setTouched(true);
    onBlur?.(e);
    const [d, t] = splitStamp(typed);
    if (d) setTyped(`${tidyDmy(d)}${t ? ` ${t}` : ''}`);
  };
  const openPanel = () => {
    setPending({ date: entered, time: TIME_PATTERN.test(shownTime) ? shownTime : '' });
    setOpen(true);
  };
  const apply = () => {
    // The time is mandatory: both the date and the time must be chosen to apply.
    if (!pending.date || !TIME_PATTERN.test(pending.time)) return;
    commit(`${toDmy(pending.date)} ${pending.time}`);
    setOpen(false);
    trigger.current?.focus();
  };
  const summary = pending.date
    ? `${new Date(pending.date.y, pending.date.m - 1, pending.date.d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}${
        TIME_PATTERN.test(pending.time) ? ` at ${to12h(pending.time)}` : ''
      }`
    : 'Choose a date and a time';
  const clear = () => {
    commit('');
    field.current?.focus();
  };
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  const stored = (d: YmdParts) => toIso(d);
  const problem = ((): string | undefined => {
    if (disabled || readOnly) return undefined;
    if (!shown.trim()) return required && touched ? 'Enter the date and time.' : undefined;
    if (!entered) return touched || shown.length >= 10 ? 'Enter a valid date.' : undefined;
    if (minDate && compareYmd(entered, minDate) < 0) return `Enter a date on or after ${toDmy(minDate)}.`;
    if (maxDate && compareYmd(entered, maxDate) > 0) return `Enter a date on or before ${toDmy(maxDate)}.`;
    if (isDateDisabled?.(stored(entered))) return 'This date is not available.';
    if (!TIME_PATTERN.test(shownTime)) return touched || shown.length >= 16 ? 'Enter a time as HH:mm (24-hour).' : undefined;
    return undefined;
  })();
  const canClear = (clearable ?? !required) && !disabled && !readOnly && shown !== '';

  const picker = (
    <span className="row gap-1">
      {canClear && (
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Clear date and time" onClick={clear}>
          <Icon path={CLEAR_ICON} className="size-4" />
        </Button>
      )}
      <Button ref={trigger} type="button" variant="ghost" size="icon-sm" aria-label="Choose date and time" aria-haspopup="dialog" aria-expanded={open} disabled={disabled || readOnly} onClick={() => (open ? setOpen(false) : openPanel())}>
        <Icon path={CALENDAR_ICON} className="size-5" />
      </Button>
    </span>
  );

  return (
    <div ref={wrap} className="relative">
      <Input
        {...rest}
        ref={field}
        id={inputId}
        value={shown}
        required={required}
        error={error ?? problem}
        watermark={DATE_TIME_WATERMARK}
        inputMode="numeric"
        maxLength={16}
        disabled={disabled}
        readOnly={readOnly}
        onChange={typeIn}
        onBlur={leave}
        trailingAddon={picker}
      />
      {open && (
        <Calendar
          selected={pending.date}
          min={minDate}
          max={maxDate}
          isDisabled={isDateDisabled ? (d) => isDateDisabled(stored(d)) : undefined}
          hideOutOfRange={hideOutOfRange}
          onPick={(d) => setPending((p) => ({ ...p, date: d }))}
          onClose={close}
          title={
            <div className="date-panel-title mb-2">
              <Icon path={CALENDAR_ICON} className="size-5 text-[var(--field-card-selected)]" />
              Select date
            </div>
          }
          aside={<TimeColumns time={pending.time} step={minuteStep} onChange={(time) => setPending((p) => ({ ...p, time }))} />}
          footer={
            <div className="date-panel-footer">
              <span className="date-panel-summary">{summary}</span>
              <span className="row gap-2">
                <Button type="button" variant="secondary" size="sm" onClick={close}>
                  Cancel
                </Button>
                <Button type="button" size="sm" disabled={!pending.date || !TIME_PATTERN.test(pending.time)} onClick={apply}>
                  Apply
                </Button>
              </span>
            </div>
          }
        />
      )}
    </div>
  );
}
