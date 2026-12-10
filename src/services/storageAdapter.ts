import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function getUploadBaseDir(): string {
  const configured = process.env.UPLOAD_DIR?.trim();
  return configured ? path.resolve(configured) : path.resolve(process.cwd(), 'public', 'uploads');
}

function isCloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME?.trim() &&
      process.env.CLOUDINARY_API_KEY?.trim() &&
      process.env.CLOUDINARY_API_SECRET?.trim()
  );
}

export async function saveWorkerImage(params: {
  workerId: number;
  buffer: Buffer;
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
}): Promise<string> {
  if (isCloudinaryConfigured()) {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME!.trim();
    const apiKey = process.env.CLOUDINARY_API_KEY!.trim();
    const apiSecret = process.env.CLOUDINARY_API_SECRET!.trim();
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = 'gofix/workers';
    const publicId = `worker-${params.workerId}-${crypto.randomUUID()}`;

    const signBase = `folder=${folder}&public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
    const signature = crypto.createHash('sha1').update(signBase).digest('hex');

    const form = new FormData();
    form.append('file', `data:${params.mime};base64,${params.buffer.toString('base64')}`);
    form.append('api_key', apiKey);
    form.append('timestamp', String(timestamp));
    form.append('folder', folder);
    form.append('public_id', publicId);
    form.append('signature', signature);

    const resp = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`, {
      method: 'POST',
      body: form,
    });
    if (!resp.ok) {
      throw new Error('CLOUD_UPLOAD_FAILED');
    }
    const json = (await resp.json()) as { secure_url?: string };
    if (!json.secure_url) {
      throw new Error('CLOUD_UPLOAD_FAILED');
    }
    return json.secure_url;
  }

  // Persistent volume / local disk fallback with strict path confinement
  const baseDir = getUploadBaseDir();
  const workersDir = path.resolve(baseDir, 'workers');
  fs.mkdirSync(workersDir, { recursive: true });

  const ext = params.mime === 'image/png' ? 'png' : params.mime === 'image/webp' ? 'webp' : 'jpg';
  const fileName = `${params.workerId}-${crypto.randomUUID()}.${ext}`;
  const resolved = path.resolve(workersDir, fileName);
  if (!resolved.startsWith(workersDir + path.sep)) {
    throw new Error('INVALID_UPLOAD_PATH');
  }
  fs.writeFileSync(resolved, params.buffer);
  return `/uploads/workers/${fileName}`;
}

export function deleteLocalUploadIfExists(imageUrl: string): void {
  if (!imageUrl.startsWith('/uploads/workers/')) return;
  const baseDir = getUploadBaseDir();
  const workersDir = path.resolve(baseDir, 'workers');
  const fileName = path.basename(imageUrl);
  const resolved = path.resolve(workersDir, fileName);
  if (resolved.startsWith(workersDir + path.sep) && fs.existsSync(resolved)) {
    try {
      fs.unlinkSync(resolved);
    } catch {
      // Ignore cleanup errors
    }
  }
}
