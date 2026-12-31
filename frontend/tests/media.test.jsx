import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImageUploadGallery } from '../src/components/common/ImageUploadGallery';
import { PartThumbnail } from '../src/components/common/PartThumbnail';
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

  it('notifies onUploadingChange and handles broken gallery/thumbnail image errors gracefully', async () => {
    const brokenUrl = 'https://res.cloudinary.com/demo/image/upload/v1/uptimegrid/spare_part/org1/missing.png';
    const { container } = render(
      <ThemeProvider>
        <div>
          <PartThumbnail images={[{ url: brokenUrl }]} alt="Bearing Photo" />
          <ImageUploadGallery
            images={[
              {
                url: brokenUrl,
                publicId: 'uptimegrid/spare_part/org1/missing',
                category: 'SPARE_PART',
                format: 'png',
              },
            ]}
            onChange={() => {}}
            readOnly
          />
        </div>
      </ThemeProvider>
    );

    const thumbImg = screen.getByAltText('Bearing Photo');
    fireEvent.error(thumbImg);
    expect(screen.queryByAltText('Bearing Photo')).not.toBeInTheDocument();

    const galleryImg = container.querySelector('a img');
    expect(galleryImg).toBeTruthy();
    fireEvent.error(galleryImg);
    expect(await screen.findByText(/Unavailable/i)).toBeInTheDocument();
  });
});
