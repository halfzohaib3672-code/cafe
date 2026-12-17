// Real-Time Multi-Device Sync Bus & Shared Local Date Helper

export const APP_BUILD_VERSION = '20261211c';

export function toLocalDateStr(input = new Date()) {
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    return input.trim();
  }
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const clients = new Set();

const syncState = {
  version: 1,
  app_build: APP_BUILD_VERSION,
  scope: 'init',
  business_date: toLocalDateStr(),
  updated_at: new Date().toISOString(),
};

function sendSseEvent(res, eventName, payload) {
  try {
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
  } catch (err) {
    clients.delete(res);
  }
}

export function notifyChange(scope = 'db') {
  syncState.version += 1;
  syncState.scope = String(scope || 'db');
  syncState.business_date = toLocalDateStr();
  syncState.updated_at = new Date().toISOString();
  for (const res of clients) {
    sendSseEvent(res, 'sync', syncState);
  }
  return { ...syncState };
}

export function getSyncStatus() {
  return {
    success: true,
    ...syncState,
    business_date: toLocalDateStr(),
    connected_clients: clients.size,
  };
}

export function registerClient(req, res) {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  clients.add(res);
  sendSseEvent(res, 'sync', { ...syncState, business_date: toLocalDateStr(), connected_clients: clients.size });

  const keepAlive = setInterval(() => {
    try {
      res.write(`: keepalive ${Date.now()}\n\n`);
    } catch (e) {
      clearInterval(keepAlive);
      clients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    clients.delete(res);
  });
}

export default {
  APP_BUILD_VERSION,
  toLocalDateStr,
  notifyChange,
  getSyncStatus,
  registerClient,
};
