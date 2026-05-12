'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  createAuthCache,
  getForwardedIdentity,
  isTrustedProxyRequest,
  normalizeWindowsUsername
} = require('../src/auth');

test('normalizeWindowsUsername strips domain and lowercases', () => {
  assert.equal(normalizeWindowsUsername('PAARLMEDIA\\Jane.Doe'), 'jane.doe');
  assert.equal(normalizeWindowsUsername('jane.doe@paarlmedia.local'), 'jane.doe');
});

test('iis trust rules reject spoofed forwarded headers from non-loopback sources', () => {
  const config = {
    authMode: 'iis',
    isLoopbackBinding: true,
    trustProxyLoopbackOnly: true,
    allowedProxyIps: ['127.0.0.1', '::1'],
    forwardedUserHeaders: ['X-Forwarded-User']
  };

  const req = {
    headers: { 'x-forwarded-user': 'PAARLMEDIA\\Alice' },
    socket: { remoteAddress: '10.0.0.25' }
  };

  assert.equal(isTrustedProxyRequest(req, config), false);
  assert.equal(getForwardedIdentity(req, config), null);
});

test('iis trust rules allow loopback forwarded headers', () => {
  const config = {
    authMode: 'iis',
    isLoopbackBinding: true,
    trustProxyLoopbackOnly: true,
    allowedProxyIps: ['127.0.0.1', '::1'],
    forwardedUserHeaders: ['X-Forwarded-User']
  };

  const req = {
    headers: { 'x-forwarded-user': 'PAARLMEDIA\\Alice' },
    socket: { remoteAddress: '127.0.0.1' }
  };

  const identity = getForwardedIdentity(req, config);
  assert.ok(identity);
  assert.equal(identity.normalizedUsername, 'alice');
});

test('auth cache returns values before expiry and clears expired entries', async () => {
  const cache = createAuthCache(20);
  cache.set('alice', { id: 1 });
  assert.deepEqual(cache.get('alice'), { id: 1 });

  await new Promise((resolve) => setTimeout(resolve, 35));
  assert.equal(cache.get('alice'), null);
});
