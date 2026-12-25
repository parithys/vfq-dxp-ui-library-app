import { useState } from 'react';
import type { ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { DateTimeInput } from '../../src';
import { docsParameters } from '../_shared/docs';

type DateTimeArgs = ComponentProps<typeof DateTimeInput>;

function Controlled({ initial = '', ...args }: Omit<DateTimeArgs, 'value' | 'onChange'> & { initial?: string; onChange?: DateTimeArgs['onChange'] }) {
  const [value, setValue] = useState(initial);
  return (
    <div className="stack gap-2" style={{ maxWidth: 640, minHeight: 540 }}>
      <DateTimeInput {...args} value={value} onChange={(e) => { setValue(e.target.value); args.onChange?.(e); }} />
      <p className="caption-muted">Stored value: <code>{value || '(empty)'}</code></p>
    </div>
  );
}

const meta = {
  title: 'Forms/Date Time Input',
  component: DateTimeInput,
  parameters: {
    ...docsParameters({
      purpose: 'One field for a date and a time: type DD/MM/YYYY HH:mm, or pick the day, hour, minute and AM/PM in the panel opened by the icon at the right edge. Its states are shown under Date Input.',
      source: 'src/components/primitives/DateInput.tsx, src/lib/dateField.ts',
      variants: ['One variant: the stored value is always YYYY-MM-DD HH:mm (24-hour), or "" while the field does not hold both a date and a time.'],
      states: ['Empty', 'Populated', 'Panel open', 'Date without a time', 'Disabled', 'Read-only', 'Required', 'Error (from the owner, or the field\'s own message)'],
      events: ['onChange(e): `e.target.value` is the stored value. The panel writes to the field only on Apply; Cancel, Escape or a press outside discards what was picked.'],
      usage: [
        'Use it wherever both parts are needed; use DateInput for a date alone.',
        '`minuteStep` (default 15) sets the minutes the panel offers; any minute can still be typed.',
        '`min`, `max`, `isDateDisabled`, `hideOutOfRange` and `clearable` work as in DateInput, with ISO dates.',
      ],
      validation: ['Without an `error` from the owner the field reports a missing time, an unreal date, a date out of range and, once left, an empty required field.'],
      accessibility: ['The button is named "Choose date and time". In the panel the times are listboxes named "Hour", "Min" and "AM/PM". Escape, Cancel and Apply close the panel and return focus to the button.'],
      devices: ['The times sit beside the calendar, and under it on a narrow screen.'],
    }),
  },
  argTypes: {
    label: { control: 'text', description: 'Visible label.' },
    helperText: { control: 'text', description: 'Muted text under the field.' },
    error: { control: 'text', description: 'Error message from the owner.' },
    minuteStep: { control: 'number', description: 'Minutes between the minutes the panel offers.' },
    required: { control: 'boolean', description: 'Asterisk and aria-required.' },
    disabled: { control: 'boolean', description: 'Unavailable, button disabled.' },
    readOnly: { control: 'boolean', description: 'Shown, not editable, button disabled.' },
    value: { control: false },
    onChange: { action: 'changed' },
  },
  args: { label: 'Date and Time', value: '', onChange: fn() },
  render: (args) => <Controlled {...args} />,
} satisfies Meta<typeof DateTimeInput>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const PickFromPanel: Story = {
  render: (args) => <Controlled {...args} initial="2026-03-15 09:00" />,
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    const pick = (list: string, name: string) => userEvent.click(within(c.getByRole('listbox', { name: list })).getByRole('option', { name }));
    await userEvent.click(c.getByRole('button', { name: 'Choose date and time' }));
    await userEvent.click(c.getByRole('gridcell', { name: '20 March 2026' }));
    await pick('Hour', '02');
    await pick('Min', '30');
    await pick('AM/PM', 'PM');
    await expect(c.getByText('2026-03-15 09:00')).toBeVisible();
    await userEvent.click(c.getByRole('button', { name: 'Apply' }));
    await expect(c.getByLabelText('Date and Time')).toHaveValue('20/03/2026 14:30');
    await expect(c.getByText('2026-03-20 14:30')).toBeVisible();
    await waitFor(() => expect(c.queryByRole('dialog')).toBeNull());
    await expect(c.getByRole('button', { name: 'Choose date and time' })).toHaveFocus();
  },
};

export const CancelKeepsTheValue: Story = {
  render: (args) => <Controlled {...args} initial="2026-03-15 09:00" />,
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(c.getByRole('button', { name: 'Choose date and time' }));
    await userEvent.click(c.getByRole('gridcell', { name: '20 March 2026' }));
    await userEvent.click(c.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(c.queryByRole('dialog')).toBeNull());
    await expect(c.getByLabelText('Date and Time')).toHaveValue('15/03/2026 09:00');
  },
};

export const ApplyNeedsBoth: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(c.getByRole('button', { name: 'Choose date and time' }));
    await expect(c.getByRole('button', { name: 'Apply' })).toBeDisabled();
    await userEvent.click(within(c.getByRole('listbox', { name: 'Hour' })).getByRole('option', { name: '09' }));
    await expect(c.getByRole('button', { name: 'Apply' })).toBeDisabled();
    await userEvent.click(c.getAllByRole('gridcell', { name: /^15 / })[0]);
    await expect(c.getByRole('button', { name: 'Apply' })).toBeEnabled();
  },
};

export const MissingTime: Story = {
  args: { required: true },
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.type(c.getByLabelText('Date and Time', { exact: false, selector: 'input' }), '23/12/2026');
    await userEvent.tab();
    await expect(c.getByRole('alert')).toHaveTextContent('Enter a time as HH:mm');
    await expect(c.getByText('(empty)')).toBeVisible();
  },
};
