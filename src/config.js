'use strict';

const fs = require('node:fs');
const path = require('node:path');

function parseBoolean(value, defaultValue) {
  if (value === undefined || value === null || value === '') return defaultValue;
  return ['1', 'true', 'yes', 'on'].includes(String(value).trim().toLowerCase());
}

function parseNumber(value, defaultValue) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : defaultValue;
}

function parseCsv(value, fallback = []) {
  if (!value) return fallback;
  return String(value)
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function isLoopbackHost(host) {
  return ['127.0.0.1', '::1', 'localhost'].includes(String(host || '').toLowerCase());
}

function loadEnvFile(filePath = path.resolve(__dirname, '..', '.env')) {
  if (!fs.existsSync(filePath)) return {};

  const fileValues = {};
  const contents = fs.readFileSync(filePath, 'utf8');
  for (const line of contents.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const separatorIndex = trimmed.indexOf('=');
    if (separatorIndex === -1) continue;

    const key = trimmed.slice(0, separatorIndex).trim();
    let value = trimmed.slice(separatorIndex + 1).trim();

    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith('\'') && value.endsWith('\''))) {
      value = value.slice(1, -1);
    }

    fileValues[key] = value;
  }

  return fileValues;
}

function loadConfig(env = process.env) {
  const mergedEnv = { ...loadEnvFile(), ...env };
  const authMode = String(mergedEnv.AUTH_MODE || (parseBoolean(mergedEnv.USE_IIS_AUTH, false) ? 'iis' : 'ntlm')).toLowerCase();
  const bindHost = mergedEnv.BIND_HOST || (authMode === 'iis' ? '127.0.0.1' : '0.0.0.0');

  return {
    nodeEnv: mergedEnv.NODE_ENV || 'development',
    port: parseNumber(mergedEnv.PORT, 3000),
    bindHost,
    authMode,
    authDebug: parseBoolean(mergedEnv.AUTH_DEBUG, false),
    logDir: mergedEnv.LOG_DIR || 'logs',
    ntlmDomain: mergedEnv.NTLM_DOMAIN || 'PAARLMEDIA',
    forwardedUserHeaders: parseCsv(mergedEnv.FORWARDED_USER_HEADERS, ['X-Forwarded-User', 'X-Remote-User', 'Remote-User']),
    trustProxyLoopbackOnly: parseBoolean(mergedEnv.TRUST_PROXY_LOOPBACK_ONLY, true),
    allowedProxyIps: parseCsv(mergedEnv.ALLOWED_PROXY_IPS, ['127.0.0.1', '::1', '::ffff:127.0.0.1']),
    dbDriver: mergedEnv.DB_DRIVER || 'ODBC Driver 18 for SQL Server',
    dbServer: mergedEnv.DB_SERVER || 'VIEWPOINT-DB-DEV',
    dbName: mergedEnv.DB_NAME || 'LeadTrackerCRM',
    dbTrustedConnection: parseBoolean(mergedEnv.DB_TRUSTED_CONNECTION, true),
    dbEncrypt: parseBoolean(mergedEnv.DB_ENCRYPT, false),
    dbTrustServerCertificate: parseBoolean(mergedEnv.DB_TRUST_SERVER_CERTIFICATE, true),
    isLoopbackBinding: isLoopbackHost(bindHost)
  };
}

function buildDbConfig(config) {
  return {
    connectionString: `
      Driver={${config.dbDriver}};
      Server=${config.dbServer};
      Database=${config.dbName};
      Trusted_Connection=${config.dbTrustedConnection ? 'Yes' : 'No'};
      TrustServerCertificate=${config.dbTrustServerCertificate ? 'Yes' : 'No'};
    `,
    options: {
      encrypt: config.dbEncrypt
    }
  };
}

module.exports = {
  buildDbConfig,
  isLoopbackHost,
  loadEnvFile,
  loadConfig,
  parseBoolean,
  parseCsv
};
