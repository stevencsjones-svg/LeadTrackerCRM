'use strict';

const DIAGNOSTIC_HEADER_NAMES = [
  'x-forwarded-user',
  'x-iisnode-auth_user',
  'x-iisnode-auth_type',
  'x-iisnode-logon_user',
  'x-iisnode-remote_user',
  'x-original-url',
  'x-arr-log-id',
  'x-forwarded-for',
  'x-forwarded-proto',
  'authorization',
  'host'
];

const IIS_IDENTITY_HEADER_NAMES = [
  'x-forwarded-user',
  'x-iisnode-logon_user',
  'x-iisnode-auth_user',
  'x-iisnode-remote_user'
];

function normalizeWindowsUsername(value) {
  if (!value) return '';

  let normalized = String(value).trim();
  if (!normalized) return '';

  if (normalized.includes('\\')) {
    normalized = normalized.split('\\').pop();
  }

  if (normalized.includes('/')) {
    normalized = normalized.split('/').pop();
  }

  if (normalized.includes('@')) {
    normalized = normalized.split('@')[0];
  }

  return normalized.trim().toLowerCase();
}

function createAuthCache(ttlMs) {
  const cache = new Map();

  return {
    get(username) {
      const entry = cache.get(username);
      if (entry && entry.expires > Date.now()) return entry.user;
      if (entry) cache.delete(username);
      return null;
    },
    set(username, user) {
      cache.set(username, { user, expires: Date.now() + ttlMs });
    },
    clear() {
      cache.clear();
    },
    size() {
      return cache.size;
    }
  };
}

function normalizeRemoteAddress(value) {
  if (!value) return '';
  const normalized = String(value).trim().toLowerCase();
  if (normalized === '::1') return '::1';
  if (normalized.startsWith('::ffff:')) return normalized.slice(7);
  return normalized;
}

function isTrustedProxyRequest(req, config) {
  const remoteAddress = normalizeRemoteAddress(
    req.ip || req.socket?.remoteAddress || req.connection?.remoteAddress || ''
  );

  if (!remoteAddress) return false;
  if (!config.isLoopbackBinding) return false;
  if (!config.trustProxyLoopbackOnly) return true;

  const allowed = new Set((config.allowedProxyIps || []).map(normalizeRemoteAddress));
  return allowed.has(remoteAddress);
}

function isTrustedIisNodeNamedPipeRequest(req, config, headers) {
  if (config.authMode !== 'iis') return false;

  const remoteAddress = normalizeRemoteAddress(
    req.ip || req.socket?.remoteAddress || req.connection?.remoteAddress || ''
  );
  const hasBlankAddressing = !remoteAddress && !req.ip && (!Array.isArray(req.ips) || req.ips.length === 0) && !req.socket?.remoteAddress;

  return hasBlankAddressing && Boolean(headers['x-original-url']) && Boolean(headers.host);
}

function redactAuthorizationHeader(value) {
  if (!value || typeof value !== 'string') return null;
  const scheme = value.trim().split(/\s+/, 1)[0];
  return scheme ? `${scheme} present` : 'present';
}

function getDiagnosticHeaders(req) {
  const headers = {};

  for (const headerName of DIAGNOSTIC_HEADER_NAMES) {
    const value = req.headers[String(headerName).toLowerCase()];
    if (headerName === 'authorization') {
      headers[headerName] = redactAuthorizationHeader(value);
    } else {
      headers[headerName] = typeof value === 'string' ? value : null;
    }
  }

  return headers;
}

function getAuthInspection(req, config) {
  const headers = getDiagnosticHeaders(req);
  const trustedProxySource = isTrustedProxyRequest(req, config);
  const trustedIisNodeNamedPipe = isTrustedIisNodeNamedPipeRequest(req, config, headers);
  const trustedRequestSource = trustedProxySource || trustedIisNodeNamedPipe;
  const trustPath = trustedProxySource ? 'trusted_loopback_proxy' : (trustedIisNodeNamedPipe ? 'trusted_iisnode_named_pipe' : null);
  const inspection = {
    remoteIpSeenByExpress: normalizeRemoteAddress(req.ip || req.socket?.remoteAddress || req.connection?.remoteAddress || ''),
    reqIp: req.ip || '',
    reqIps: Array.isArray(req.ips) ? req.ips : [],
    socketRemoteAddress: req.socket?.remoteAddress || '',
    headers,
    authMode: config.authMode,
    trustedProxySource: trustedRequestSource,
    trustPath,
    rawForwardedIdentity: null,
    normalizedUsername: '',
    identitySource: null,
    failureReason: null
  };

  if (config.authMode === 'mock') {
    inspection.identitySource = 'mock';
    inspection.rawForwardedIdentity = 'mockadmin';
    inspection.normalizedUsername = 'mockadmin';
    return inspection;
  }

  if (config.authMode === 'iis') {
    if (!trustedRequestSource) {
      inspection.failureReason = 'untrusted_proxy_source';
      return inspection;
    }

    const identityHeaders = [
      ...(config.forwardedUserHeaders || []),
      ...IIS_IDENTITY_HEADER_NAMES
    ].filter((headerName, index, list) => list.indexOf(headerName) === index);

    for (const headerName of identityHeaders) {
      const value = req.headers[String(headerName).toLowerCase()];
      if (typeof value === 'string' && value.trim()) {
        inspection.rawForwardedIdentity = value.trim();
        inspection.identitySource = headerName;
        break;
      }
    }

    if (inspection.rawForwardedIdentity === null) {
      inspection.failureReason = 'missing_iis_identity_header';
      return inspection;
    }

    inspection.normalizedUsername = normalizeWindowsUsername(inspection.rawForwardedIdentity);
    if (!inspection.normalizedUsername) {
      inspection.failureReason = 'empty_forwarded_identity_from_proxy';
    }

    return inspection;
  }

  inspection.identitySource = 'ntlm';
  inspection.rawForwardedIdentity = req.ntlm && req.ntlm.UserName ? req.ntlm.UserName : null;
  if (!inspection.rawForwardedIdentity) {
    inspection.failureReason = 'missing_ntlm_identity';
    return inspection;
  }

  inspection.normalizedUsername = normalizeWindowsUsername(inspection.rawForwardedIdentity);
  if (!inspection.normalizedUsername) {
    inspection.failureReason = 'empty_forwarded_identity';
  }

  return inspection;
}

function getForwardedIdentity(req, config) {
  const inspection = getAuthInspection(req, config);
  if (inspection.authMode !== 'iis') return null;
  if (inspection.failureReason) return null;

  return {
    rawUsername: inspection.rawForwardedIdentity,
    normalizedUsername: inspection.normalizedUsername,
    source: inspection.identitySource
  };
}

function getRequestIdentity(req, config) {
  const inspection = getAuthInspection(req, config);
  if (inspection.failureReason) return null;

  return {
    rawUsername: inspection.rawForwardedIdentity,
    normalizedUsername: inspection.normalizedUsername,
    source: inspection.identitySource
  };
}

module.exports = {
  createAuthCache,
  DIAGNOSTIC_HEADER_NAMES,
  getAuthInspection,
  getDiagnosticHeaders,
  getForwardedIdentity,
  getRequestIdentity,
  IIS_IDENTITY_HEADER_NAMES,
  isTrustedIisNodeNamedPipeRequest,
  isTrustedProxyRequest,
  redactAuthorizationHeader,
  normalizeRemoteAddress,
  normalizeWindowsUsername
};
