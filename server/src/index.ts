import { createServer } from 'node:http';
import { createApp } from './app.js';
import { config } from './config.js';
import { connectDb, disconnectDb } from './db.js';
import { attachRealtime } from './realtime/socket.js';

async function main() {
  await connectDb(config.MONGODB_URI);
  const app = createApp(config);
  const server = createServer(app);
  const realtime = attachRealtime(server, config);
  server.listen(config.PORT, () => {
    console.log(`Náš domov API běží na portu ${config.PORT} (${config.NODE_ENV}).`);
  });

  const shutdown = async (signal: string) => {
    console.log(`Přijat ${signal}, ukončuji…`);
    await realtime.close();
    server.close();
    await disconnectDb();
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((err) => {
  console.error('Server se nepodařilo spustit:', err);
  process.exit(1);
});
