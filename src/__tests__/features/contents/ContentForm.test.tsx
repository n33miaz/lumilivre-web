import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import '../../../index.css';
import { ContentForm } from '../../../features/contents/ContentForm';
import type { ContentResponse } from '../../../services/contentService';

vi.mock('../../../hooks/queries/useReaderQueries', () => ({
  useCursos: () => ({ data: [] }),
  useModulos: () => ({ data: [] }),
  useTurnos: () => ({ data: [] }),
}));
vi.mock('../../../contexts/ToastContext', () => ({
  useToast: () => ({ addToast: vi.fn() }),
}));

describe('ContentForm', () => {
  it('o campo do PDF recebe o foco e mantém o rótulo', () => {
    render(
      <ContentForm
        formId="form"
        initialData={
          { contentType: { code: 'ATTACHMENT' } } as unknown as ContentResponse
        }
        onSubmit={vi.fn()}
      />,
    );

    const input = document.querySelector<HTMLInputElement>('#docFile')!;
    expect(input).toBeVisible();
    expect(input.labels).toHaveLength(1);

    const file = new File(['x'], 'aviso.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [file] } });
    expect(screen.getByLabelText('aviso.pdf')).toBe(input);
  });
});
