import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { isTrustedSameSiteOrigin } from './src/server/auth.ts';
import { startScheduledBackupWorker } from './src/server/cmsBackupRoutes.ts';
import { db, initDatabase } from './src/server/db.ts';
import { handleRobotsTxt, handleSitemapXml } from './src/server/extraRoutes.ts';
import { processRazorpayWebhookEventAsync } from './src/server/razorpay.ts';
import { createApiRouter } from './src/server/routes.ts';

async function startServer() {
  initDatabase();
  startScheduledBackupWorker();

  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Enterprise security headers (compatible with AI Studio preview iframe, Vite dev, Google Maps, Fonts, OCR Workers & Razorpay)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(self), payment=(self "https://checkout.razorpay.com")'
    );
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    if (process.env.NODE_ENV === 'production') {
      res.setHeader(
        'Content-Security-Policy',
        [
          "default-src 'self'",
          "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: https://checkout.razorpay.com https://maps.googleapis.com https://maps.gstatic.com",
          "worker-src 'self' blob:",
          "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
          "font-src 'self' data: https://fonts.gstatic.com",
          "img-src 'self' data: blob: https:",
          "connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com https://maps.googleapis.com https://maps.gstatic.com https://nominatim.openstreetmap.org https://checkout.razorpay.com https://cdn.jsdelivr.net https://tessdata.projectnaptha.com ws: wss:",
          "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://www.google.com https://maps.google.com https://www.openstreetmap.org",
          "object-src 'none'",
          "base-uri 'self'",
        ].join('; ')
      );
    }
    next();
  });

  // Razorpay Webhook must read raw body for HMAC-SHA256 verification before express.json()
  app.post(
    '/api/webhooks/razorpay',
    express.raw({ type: 'application/json', limit: '1mb' }),
    async (req, res) => {
      const signature = String(req.headers['x-razorpay-signature'] || '');
      const eventId = req.headers['x-razorpay-event-id']
        ? String(req.headers['x-razorpay-event-id'])
        : undefined;
      const rawBody = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}));

      const result = await processRazorpayWebhookEventAsync({
        rawBody,
        signatureHeader: signature,
        eventIdHeader: eventId,
      });

      if (!result.ok) {
        res.status(result.statusCode).json({ error: result.error });
        return;
      }
      res.status(200).json({ ok: true, duplicate: Boolean(result.duplicate), eventType: result.eventType });
    }
  );

  app.use(express.json({ limit: '2mb' }));

  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Malformed JSON request payload.' });
      return;
    }
    next(err);
  });

  // Technical SEO endpoints
  app.get('/sitemap.xml', handleSitemapXml);
  app.get('/robots.txt', handleRobotsTxt);

  // Server-side SEO redirects for non-API storefront paths
  app.use((req, res, next) => {
    if (
      req.method !== 'GET' ||
      req.path.startsWith('/api/') ||
      req.path.startsWith('/src/') ||
      req.path.startsWith('/@')
    ) {
      next();
      return;
    }
    const row = db
      .prepare('SELECT to_path, status_code FROM seo_redirects WHERE from_path = ? AND is_active = 1 LIMIT 1')
      .get(req.path) as { to_path: string; status_code: number } | undefined;
    if (row) {
      res.redirect(row.status_code === 302 ? 302 : 301, row.to_path);
      return;
    }
    next();
  });

  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (typeof origin === 'string' && isTrustedSameSiteOrigin(origin, req)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  app.use('/api', createApiRouter());

  // Never fall through unmatched /api/* routes to SPA HTML or leak internal error traces
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use(
    (err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (req.path.startsWith('/api')) {
        console.error('[API Error]', err);
        res.status(500).json({ error: 'An unexpected server error occurred.' });
        return;
      }
      next(err);
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const enableHmr = process.env.ENABLE_HMR === 'true' && process.env.DISABLE_HMR !== 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: enableHmr ? { server: httpServer } : false,
        ws: enableHmr ? { server: httpServer } : false,
        watch: enableHmr ? {} : null,
      },
      appType: 'spa',
    });
    if (!enableHmr) {
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    invalidate: noop,
    decline: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {
  constructor(err) {
    super();
    this.textContent = err?.message || 'Vite Error';
  }
}
if (typeof customElements !== 'undefined' && !customElements.get('vite-error-overlay')) {
  customElements.define('vite-error-overlay', ErrorOverlay);
}
`);
      });
    }
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const port = Number(process.env.PORT || 3000);
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`BookCraft Studio server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start BookCraft Studio server:', err);
  process.exit(1);
});
