'use strict';
process.env.AUTH_MODE = 'iis';
process.env.AUTH_DEBUG = 'true';
const { createApp } = require('./src/app');
const { loadConfig } = require('./src/config');

const config = loadConfig();
const { app, getPool } = createApp({ config });
const rawProcessPort = process.env.PORT;
const effectiveListenTarget = rawProcessPort || config.port;
const effectiveBindTarget = rawProcessPort ? rawProcessPort : `${config.bindHost}:${config.port}`;

const onListening = async () => {
  console.log(`\n  Lead Tracker API running on ${effectiveBindTarget}`);
  console.log(`  Runtime config: ${JSON.stringify({
    authMode: config.authMode,
    authDebug: config.authDebug,
    bindHost: config.bindHost,
    port: config.port,
    rawProcessEnvPort: rawProcessPort || null,
    effectiveListenTarget: effectiveBindTarget
  })}`);

  if (config.authMode === 'iis' && !config.isLoopbackBinding) {
    console.warn('  Warning: IIS mode is not bound to loopback. This weakens proxy trust assumptions.');
  }

  try {
    await getPool();
    console.log('  Ready!\n');
  } catch (err) {
    console.error('Could not connect to SQL Server:', err.message);
    console.error('Check environment configuration.\n');
  }
};

if (rawProcessPort) {
  app.listen(effectiveListenTarget, onListening);
} else {
  app.listen(effectiveListenTarget, config.bindHost, onListening);
}
