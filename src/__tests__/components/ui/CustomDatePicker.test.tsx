import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CustomDatePicker } from '../../../components/ui/CustomDatePicker';

describe('CustomDatePicker', () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ['America/Sao_Paulo', '2026-03-10', '15', '2026-03-15'],
    ['Asia/Tokyo', '2026-03-10', '15', '2026-03-15'],
    ['America/Sao_Paulo', '2026-02-10', '28', '2026-02-28'],
    ['Asia/Tokyo', '2026-03-10', '1', '2026-03-01'],
    ['America/Sao_Paulo', '2026-12-10', '31', '2026-12-31'],
    ['Asia/Tokyo', '2026-12-10', '31', '2026-12-31'],
    ['Asia/Tokyo', '2026-01-10', '1', '2026-01-01'],
  ])('in %s, from %s, day %s is stored as %s', (zone, value, day, expected) => {
    vi.stubEnv('TZ', zone);
    const onChange = vi.fn();
    render(<CustomDatePicker value={value} onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: day }));

    expect(onChange.mock.lastCall?.[0].target.value).toBe(expected);
  });
});
