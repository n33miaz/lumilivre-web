import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import '../../../index.css';
import { ImageUploader } from '../../../components/ui/ImageUploader';

describe('ImageUploader', () => {
  beforeAll(() => {
    URL.createObjectURL = vi.fn(() => 'blob:capa');
  });

  it('o campo da capa recebe o foco e mantém o rótulo', () => {
    const onImageChange = vi.fn();
    render(<ImageUploader onImageChange={onImageChange} />);

    const input = screen.getByLabelText('Alterar Capa');
    // `display: none` tiraria o campo da ordem do Tab.
    expect(input).not.toHaveStyle({ display: 'none' });
    input.focus();
    expect(input).toHaveFocus();

    const file = new File(['x'], 'capa.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [file] } });
    expect(onImageChange).toHaveBeenCalledWith(file);
  });

  it('só leitura não oferece o campo', () => {
    render(<ImageUploader onImageChange={vi.fn()} readOnly />);
    expect(screen.queryByLabelText('Alterar Capa')).not.toBeInTheDocument();
  });
});
