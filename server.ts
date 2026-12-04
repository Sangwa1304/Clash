import { register } from 'tsx/esm/api';

register();

const { startServer } = await import('./src/server/httpServer');
await startServer();
