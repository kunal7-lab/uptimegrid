import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImageUploadGallery } from '../src/components/common/ImageUploadGallery';
import { ThemeProvider } from '../src/context/ThemeContext';
import { mediaApi } from '../src/services/api';

describe('ImageUploadGallery (Cloudinary Frontend Component)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unsupported non-image files cleanly without calling API', async () => {
    const uploadSpy = vi.spyOn(mediaApi, 'uploadImage');
    const user = userEvent.setup({ applyAccept: false });

    render(
      <ThemeProvider>
        <ImageUploadGallery images={[]} onChange={() => {}} />
      </ThemeProvider>
    );

    const input = document.querySelector('input[type="file"]');
    const svgFile = new File(['<svg></svg>'], 'bad.svg', { type: 'image/svg+xml' });
    await user.upload(input, svgFile);

    expect(await screen.findByText(/Unsupported format/i)).toBeInTheDocument();
    expect(uploadSpy).not.toHaveBeenCalled();
  });

  it('uploads valid PNG, renders optimized preview, and deletes via mediaApi', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-preview');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const uploadedAsset = {
      url: 'https://res.cloudinary.com/demo/image/upload/v1/uptimegrid/spare_part/org1/abc.png',
      publicId: 'uptimegrid/spare_part/org1/abc',
      category: 'SPARE_PART',
      format: 'png',
    };

    const uploadSpy = vi.spyOn(mediaApi, 'uploadImage').mockResolvedValue({
      data: { image: uploadedAsset },
    });
    const deleteSpy = vi.spyOn(mediaApi, 'deleteImage').mockResolvedValue({
      data: { deleted: true },
    });

    const onChange = vi.fn();
    const user = userEvent.setup();

    const { rerender } = render(
      <ThemeProvider>
        <ImageUploadGallery images={[]} onChange={onChange} category="SPARE_PART" />
      </ThemeProvider>
    );

    const input = document.querySelector('input[type="file"]');
    const pngFile = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], 'part.png', {
      type: 'image/png',
    });
    await user.upload(input, pngFile);

    await waitFor(() => {
      expect(uploadSpy).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith([uploadedAsset]);
    });

    rerender(
      <ThemeProvider>
        <ImageUploadGallery images={[uploadedAsset]} onChange={onChange} category="SPARE_PART" />
      </ThemeProvider>
    );

    const deleteBtn = screen.getByRole('button', { name: `Delete ${uploadedAsset.publicId}` });
    await user.click(deleteBtn);

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith({
        publicId: uploadedAsset.publicId,
        targetType: undefined,
        targetId: undefined,
      });
      expect(onChange).toHaveBeenCalledWith([]);
    });
  });
});
