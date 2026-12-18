import { createRoyalServer } from './app.js';

const PORT = Number(process.env.PORT ?? 3001);
const server = createRoyalServer();

server.httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`[ROYAL PUZZLE] Authoritative server listening on http://0.0.0.0:${PORT}`);
});

const shutdown = async () => {
  console.log('\n[ROYAL PUZZLE] Shutting down gracefully...');
  await server.close();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
