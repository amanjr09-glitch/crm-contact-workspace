import { Router } from 'express';
import { subscribe } from './events.js';

/** Mounted at /api/events */
export const eventsRouter = Router();

/**
 * GET /api/events keeps the connection open and sends one line per change, using
 * Server-Sent Events: the browser's EventSource reads them and reconnects by itself if
 * the connection drops. It is one-way (server to browser), which is all this needs.
 */
eventsRouter.get('/', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    // Tells proxies such as nginx not to hold the lines back.
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 3000\n\n');

  const unsubscribe = subscribe((event) => res.write(`data: ${JSON.stringify(event)}\n\n`));
  // A comment line every 25 seconds stops idle connections from being closed in between.
  const heartbeat = setInterval(() => res.write(': keep-alive\n\n'), 25_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
});
