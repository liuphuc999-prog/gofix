import express from 'express';
import compression from 'compression';
import helmet from 'helmet';
import path from 'node:path';
import fs from 'node:fs';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import { categories, contentPages, subscriptions, users, workerProfiles } from './src/db/schema.ts';
import publicRoutes from './src/routes/publicRoutes.ts';
import authRoutes from './src/routes/authRoutes.ts';
import workerRoutes from './src/routes/workerRoutes.ts';
import adminRoutes from './src/routes/adminRoutes.ts';
import installerRoutes from './src/routes/installerRoutes.ts';
import { sweepExpiredSubscriptions } from './src/services/searchService.ts';
import { assertProductionSecurityConfig } from './src/lib/security.ts';
import { getUploadBaseDir } from './src/services/storageAdapter.ts';

dotenv.config();

async function startServer() {
  assertProductionSecurityConfig();

  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);
  app.use(compression());
  app.use(
    helmet({
      // Disabled so iframe-hosted preview and embedded contexts work smoothly
      frameguard: false,
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      contentSecurityPolicy: isProd
        ? {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'", "'unsafe-inline'", 'https://apis.google.com', 'https://*.firebaseapp.com'],
              styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
              fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
              imgSrc: [
                "'self'",
                'data:',
                'blob:',
                'https://*.tile.openstreetmap.org',
                'https://*.googleusercontent.com',
                'https://res.cloudinary.com',
              ],
              connectSrc: [
                "'self'",
                'https://identitytoolkit.googleapis.com',
                'https://securetoken.googleapis.com',
                'https://*.googleapis.com',
                'https://*.firebaseio.com',
              ],
              frameSrc: ["'self'", 'https://*.firebaseapp.com', 'https://accounts.google.com'],
              frameAncestors: ['*'],
            },
          }
        : false,
    })
  );

  app.use(express.json({ limit: '4mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  app.use((_req, res, next) => {
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Serve uploaded worker images from configurable persistent volume or public/uploads
  const uploadsRoot = getUploadBaseDir();
  fs.mkdirSync(uploadsRoot, { recursive: true });
  app.use('/uploads', express.static(uploadsRoot, { maxAge: '7d' }));

  // Modular API Routers
  app.use('/api', publicRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/worker', workerRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/installer', installerRoutes);

  // Dynamic SEO Sitemap & Robots.txt
  app.get('/robots.txt', (req, res) => {
    const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    res.type('text/plain').send(
      `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /worker-dashboard\nDisallow: /cai-dat\nSitemap: ${baseUrl}/sitemap.xml\n`
    );
  });

  app.get('/sitemap.xml', async (req, res) => {
    try {
      const baseUrl = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
      const [cats, pages, activeWorkers] = await Promise.all([
        db.select({ slug: categories.slug }).from(categories).where(eq(categories.isActive, true)),
        db.select({ slug: contentPages.slug }).from(contentPages).where(eq(contentPages.isPublished, true)),
        db
          .select({ slug: workerProfiles.slug, updatedAt: workerProfiles.updatedAt })
          .from(workerProfiles)
          .innerJoin(users, eq(workerProfiles.userId, users.id))
          .innerJoin(
            subscriptions,
            and(
              eq(subscriptions.workerId, workerProfiles.id),
              eq(subscriptions.status, 'active'),
              gt(subscriptions.expiresAt, new Date())
            )
          )
          .where(
            and(
              eq(users.isActive, true),
              eq(workerProfiles.approvalStatus, 'approved'),
              eq(workerProfiles.isHidden, false),
              isNull(workerProfiles.deletedAt),
              sql`${workerProfiles.completionPercent} >= 60`
            )
          ),
      ]);

      const urls = [
        `<url><loc>${baseUrl}/</loc><priority>1.0</priority></url>`,
        `<url><loc>${baseUrl}/tim-tho</loc><priority>0.9</priority></url>`,
        `<url><loc>${baseUrl}/nganh-nghe</loc><priority>0.8</priority></url>`,
        ...cats.map((c) => `<url><loc>${baseUrl}/tim-tho?category=${encodeURIComponent(c.slug)}</loc><priority>0.8</priority></url>`),
        ...pages.map((p) => `<url><loc>${baseUrl}/trang/${encodeURIComponent(p.slug)}</loc><priority>0.5</priority></url>`),
        ...activeWorkers.map(
          (w) =>
            `<url><loc>${baseUrl}/tho/${encodeURIComponent(w.slug)}</loc><lastmod>${new Date(w.updatedAt).toISOString().slice(0, 10)}</lastmod><priority>0.8</priority></url>`
        ),
      ];

      res
        .type('application/xml')
        .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`);
    } catch {
      res.status(500).type('text/plain').send('Error generating sitemap');
    }
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { maxAge: '7d' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`GOFIX server running on http://0.0.0.0:${port} (env=${process.env.NODE_ENV || 'development'})`);
    setInterval(() => {
      sweepExpiredSubscriptions().catch((err) => console.error('Subscription sweep error:', err));
    }, 15 * 60 * 1000);
  });
}

startServer();
