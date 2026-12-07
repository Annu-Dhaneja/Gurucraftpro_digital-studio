import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { OCRExport } from '../../src/components/ocr/OCRExport.tsx';
import { OCRTextEditor } from '../../src/components/ocr/OCRTextEditor.tsx';
import { OCRUpload } from '../../src/components/ocr/OCRUpload.tsx';
import {
  buildUniqueSafeFilenames,
  sanitizeBaseFilename,
} from '../../src/services/ocrExportService.ts';
import {
  getRequiredTrainedDataFiles,
  validateOcrImageFile,
} from '../../src/services/ocrService.ts';
import type { BatchOcrItem } from '../../src/services/ocrTypes.ts';

function makeDummyItem(id: string, filename: string, status: BatchOcrItem['status'] = 'completed'): BatchOcrItem {
  return {
    id,
    file: new File([new Uint8Array([1, 2, 3])], filename, { type: 'image/png' }),
    filename,
    sizeBytes: 1200,
    mimeType: 'image/png',
    previewUrl: 'blob:http://localhost:3000/test',
    preprocessedPreviewUrl: null,
    status,
    progress: status === 'completed' ? 100 : 0,
    statusMessage: status === 'completed' ? 'Completed' : 'Failed',
    rawText: 'Raw OCR text',
    editedText: 'Edited OCR text',
    confidence: status === 'completed' ? 92 : null,
    blocks: [],
    languageUsed: 'hin+eng',
    preprocessingUsed: true,
    appliedSkewDeg: 0,
    processingMs: status === 'completed' ? 500 : null,
    errorMessage: status === 'failed' ? 'Corrupted image' : null,
    isDuplicateFilename: false,
  };
}

describe('OCR Service Unit Tests', () => {
  it('validates allowed image formats and rejects empty, unsupported, and oversized files', () => {
    expect(
      validateOcrImageFile(new File([new Uint8Array([1, 2])], 'scan.jpg', { type: 'image/jpeg' })).valid
    ).toBe(true);
    expect(
      validateOcrImageFile(new File([new Uint8Array([1, 2])], 'scan.webp', { type: 'image/webp' })).valid
    ).toBe(true);
    expect(
      validateOcrImageFile(new File([new Uint8Array([1, 2])], 'scan.bmp', { type: 'image/bmp' })).valid
    ).toBe(true);

    const unsupported = validateOcrImageFile(new File(['abc'], 'notes.txt', { type: 'text/plain' }));
    expect(unsupported.valid).toBe(false);
    expect(unsupported.reason).toContain('Unsupported file format');

    const empty = validateOcrImageFile(new File([], 'empty.png', { type: 'image/png' }));
    expect(empty.valid).toBe(false);
    expect(empty.reason).toContain('Empty');

    const oversized = {
      name: 'huge.png',
      type: 'image/png',
      size: 55 * 1024 * 1024,
    } as File;
    expect(validateOcrImageFile(oversized).valid).toBe(false);
  });

  it('resolves exact traineddata model filenames for hin, eng, and hin+eng', () => {
    expect(getRequiredTrainedDataFiles('hin')).toEqual(['hin.traineddata.gz']);
    expect(getRequiredTrainedDataFiles('eng')).toEqual(['eng.traineddata.gz']);
    expect(getRequiredTrainedDataFiles('hin+eng')).toEqual([
      'hin.traineddata.gz',
      'eng.traineddata.gz',
    ]);
  });

  it('deduplicates duplicate original filenames while preserving numbered sequential names', () => {
    const items = [
      makeDummyItem('1', 'receipt.png'),
      makeDummyItem('2', 'receipt.png'),
      makeDummyItem('3', 'receipt.png'),
      makeDummyItem('4', 'Hindi Scan 01.jpg'),
    ];
    const orig = buildUniqueSafeFilenames(items, 'original');
    expect(orig.get('1')).toBe('receipt.txt');
    expect(orig.get('2')).toBe('receipt_2.txt');
    expect(orig.get('3')).toBe('receipt_3.txt');
    expect(orig.get('4')).toBe('Hindi_Scan_01.txt');

    const numbered = buildUniqueSafeFilenames(items, 'numbered');
    expect(numbered.get('1')).toBe('image_001.txt');
    expect(numbered.get('4')).toBe('image_004.txt');
    expect(sanitizeBaseFilename('bad<>name?.png')).toBe('bad_name');
  });
});

describe('OCRTextEditor Component Unit Tests', () => {
  it('supports Hindi/English editing, Undo/Redo, Find & Replace, Select All, and honest Clipboard feedback', async () => {
    const onChange = vi.fn();
    const initial = 'नमस्ते! Welcome to Pixel Studio.';

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    const { rerender } = render(
      <OCRTextEditor
        filename="sample.png"
        language="hin+eng"
        confidence={91}
        value={initial}
        rawText={initial}
        onChange={onChange}
      />
    );

    const textarea = screen.getByRole('textbox') as HTMLTextAreaElement;
    expect(textarea.value).toBe(initial);

    // Select All
    fireEvent.click(screen.getByRole('button', { name: 'Select All' }));
    expect(textarea.selectionStart).toBe(0);
    expect(textarea.selectionEnd).toBe(initial.length);

    // Edit text directly
    const edited = `${initial}\nनया अनुच्छेद: Edited line 2026.`;
    fireEvent.change(textarea, { target: { value: edited } });
    expect(onChange).toHaveBeenCalledWith(edited);

    rerender(
      <OCRTextEditor
        filename="sample.png"
        language="hin+eng"
        confidence={91}
        value={edited}
        rawText={initial}
        onChange={onChange}
      />
    );

    // Undo / Redo
    fireEvent.click(screen.getByRole('button', { name: /Undo edit/i }));
    expect(onChange).toHaveBeenLastCalledWith(initial);

    // Find & Replace
    fireEvent.click(screen.getByRole('button', { name: /Find & Replace/i }));
    fireEvent.change(screen.getByLabelText('Find text'), { target: { value: 'Pixel Studio' } });
    fireEvent.change(screen.getByLabelText('Replace text'), {
      target: { value: 'Pixel Batch Studio' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Replace All/i }));
    expect(onChange).toHaveBeenLastCalledWith(
      'नमस्ते! Welcome to Pixel Batch Studio.\nनया अनुच्छेद: Edited line 2026.'
    );

    // Copy All success
    fireEvent.click(screen.getByRole('button', { name: /Copy All/i }));
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/Copied extracted text to clipboard/i)).toBeInTheDocument();
    });

    // Honest clipboard error when blocked
    writeTextMock.mockRejectedValueOnce(new Error('Permission denied'));
    document.execCommand = vi.fn(() => false);
    fireEvent.click(screen.getByRole('button', { name: /Copy All/i }));
    await waitFor(() => {
      expect(screen.getByText(/Clipboard access was blocked/i)).toBeInTheDocument();
    });
  });
});

describe('OCRUpload & OCRExport Component Unit Tests', () => {
  it('displays clear alert for unsupported files and allows valid images', () => {
    const onAddFiles = vi.fn();
    render(
      <OCRUpload
        items={[]}
        maxImages={50}
        onAddFiles={onAddFiles}
        onRemoveItem={vi.fn()}
        onClearAll={vi.fn()}
      />
    );

    const input = screen.getByLabelText('Upload images for OCR') as HTMLInputElement;
    const badFile = new File(['bad'], 'readme.txt', { type: 'text/plain' });
    const goodFile = new File([new Uint8Array([1, 2, 3])], 'page1.png', { type: 'image/png' });

    fireEvent.change(input, { target: { files: [badFile, goodFile] } });
    expect(onAddFiles).toHaveBeenCalledWith([goodFile]);
    expect(screen.getByRole('alert')).toHaveTextContent(/Unsupported file format/i);
  });

  it('disables exports when zero completed items exist and enables when completed', () => {
    const { rerender } = render(<OCRExport items={[makeDummyItem('1', 'broken.jpg', 'failed')]} />);
    expect(screen.getByRole('button', { name: /Export All ZIP/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Export Combined DOCX/i })).toBeDisabled();

    rerender(<OCRExport items={[makeDummyItem('1', 'good.png', 'completed')]} />);
    expect(screen.getByRole('button', { name: /Export All ZIP/i })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: /Export Combined DOCX/i })).not.toBeDisabled();
  });
});
