import crypto from 'crypto';
import fs from 'fs';
import multer from 'multer';
import path from 'path';

export const PRIVATE_STORAGE_DIR = path.resolve(process.cwd(), 'storage', 'private');
export const PUBLIC_STORAGE_DIR = path.resolve(process.cwd(), 'storage', 'public');

for (const dir of [PRIVATE_STORAGE_DIR, PUBLIC_STORAGE_DIR]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

const ALLOWED_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.pdf',
  '.docx',
  '.doc',
  '.txt',
  '.zip',
]);

const ALLOWED_IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

const ALLOWED_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'text/plain',
  'application/zip',
  'application/x-zip-compressed',
  'application/octet-stream', // fallback when browser sends generic mime for docx/zip; checked with ext + magic bytes
]);

function createMulterStorage(targetDir: string): multer.StorageEngine {
  return multer.diskStorage({
    destination(_req, _file, cb) {
      cb(null, targetDir);
    },
    filename(_req, file, cb) {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '';
      cb(null, `${crypto.randomUUID()}${safeExt}`);
    },
  });
}

export const privateUpload = multer({
  storage: createMulterStorage(PRIVATE_STORAGE_DIR),
  limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 6 },
  fileFilter(_req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIMES.has(file.mimetype)) {
      cb(new Error('Unsupported file type. Allowed: PNG, JPG, WEBP, PDF, DOCX, DOC, TXT, ZIP.'));
      return;
    }
    cb(null, true);
  },
});

export const publicImageUpload = multer({
  storage: createMulterStorage(PUBLIC_STORAGE_DIR),
  limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 1 },
  fileFilter(_req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_IMAGE_EXTENSIONS.has(ext) || !file.mimetype.startsWith('image/')) {
      cb(new Error('Only PNG, JPG, or WEBP image files are allowed for public assets.'));
      return;
    }
    cb(null, true);
  },
});

export const publicMultiImageUpload = multer({
  storage: createMulterStorage(PUBLIC_STORAGE_DIR),
  limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 6 },
  fileFilter(_req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_IMAGE_EXTENSIONS.has(ext) || !file.mimetype.startsWith('image/')) {
      cb(new Error('Only PNG, JPG, or WEBP image files are allowed for result galleries.'));
      return;
    }
    cb(null, true);
  },
});

export function verifyMagicBytes(filePath: string, originalName: string): boolean {
  const ext = path.extname(originalName).toLowerCase();
  let fd: number | null = null;
  try {
    fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(12);
    const bytesRead = fs.readSync(fd, buf, 0, 12, 0);
    if (bytesRead === 0) return ext === '.txt';

    if (ext === '.png') {
      return (
        bytesRead >= 8 &&
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47
      );
    }
    if (ext === '.jpg' || ext === '.jpeg') {
      return bytesRead >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (ext === '.webp') {
      return (
        bytesRead >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    }
    if (ext === '.pdf') {
      return bytesRead >= 4 && buf.subarray(0, 4).toString('ascii') === '%PDF';
    }
    if (ext === '.zip' || ext === '.docx') {
      return bytesRead >= 4 && buf[0] === 0x50 && buf[1] === 0x4b;
    }
    if (ext === '.doc') {
      return bytesRead >= 4 && buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0;
    }
    if (ext === '.txt') {
      return !buf.subarray(0, bytesRead).includes(0x00);
    }
    return false;
  } catch {
    return false;
  } finally {
    if (fd !== null) fs.closeSync(fd);
  }
}

export function resolveSafeStoragePath(isPublic: boolean, storedName: string): string | null {
  const baseDir = isPublic ? PUBLIC_STORAGE_DIR : PRIVATE_STORAGE_DIR;
  const resolved = path.resolve(baseDir, path.basename(storedName));
  if (!resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  return resolved;
}

export function sanitizeDownloadFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'download';
}
