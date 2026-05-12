'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { createApp } = require('../src/app');
const { loadConfig } = require('../src/config');

function createPoolStub() {
  return {
    request() {
      return {
        query: async () => ({ recordset: [{ ok: 1 }] }),
        input() {
          return this;
        }
      };
    }
  };
}

async function withServer(app, run) {
  const server = await new Promise((resolve) => {
    const listeningServer = app.listen(0, '127.0.0.1', () => resolve(listeningServer));
  });

  try {
    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;
    await run(baseUrl);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}

test('local NTLM mode serves /api/me with mocked NTLM identity', async () => {
  const config = loadConfig({ AUTH_MODE: 'ntlm', PORT: '3000', BIND_HOST: '0.0.0.0' });
  const { app } = createApp({
    config,
    ntlmMiddleware: (req, _res, next) => {
      req.ntlm = { UserName: 'PAARLMEDIA\\Alice' };
      next();
    },
    findUserByUsername: async (username) => ({
      id: 1,
      name: 'Alice',
      email: 'alice@example.com',
      role: 'Admin',
      adUsername: username
    }),
    getPool: async () => createPoolStub()
  });

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/me`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.user.userName, 'Alice');
    assert.equal(body.auth.mode, 'ntlm');
  });
});

test('iis mode accepts forwarded identity from loopback and rejects spoof attempts', async () => {
  const trustedConfig = loadConfig({
    AUTH_MODE: 'iis',
    PORT: '3000',
    BIND_HOST: '127.0.0.1',
    FORWARDED_USER_HEADERS: 'X-Forwarded-User',
    ALLOWED_PROXY_IPS: '127.0.0.1,::1'
  });

  const { app: trustedApp } = createApp({
    config: trustedConfig,
    findUserByUsername: async (username) => ({
      id: 2,
      name: 'Bob',
      email: 'bob@example.com',
      role: 'Rep',
      adUsername: username
    }),
    getPool: async () => createPoolStub()
  });

  await withServer(trustedApp, async (baseUrl) => {
    const goodResponse = await fetch(`${baseUrl}/api/me`, {
      headers: { 'X-Forwarded-User': 'PAARLMEDIA\\Bob' }
    });
    assert.equal(goodResponse.status, 200);
    const goodBody = await goodResponse.json();
    assert.equal(goodBody.user.adUsername, 'bob');
    assert.equal(goodBody.auth.mode, 'iis');
  });

  const untrustedConfig = loadConfig({
    AUTH_MODE: 'iis',
    PORT: '3000',
    BIND_HOST: '0.0.0.0',
    FORWARDED_USER_HEADERS: 'X-Forwarded-User',
    ALLOWED_PROXY_IPS: '127.0.0.1,::1'
  });

  const { app: untrustedApp } = createApp({
    config: untrustedConfig,
    findUserByUsername: async (username) => ({
      id: 3,
      name: 'Mallory',
      email: 'mallory@example.com',
      role: 'Rep',
      adUsername: username
    }),
    getPool: async () => createPoolStub()
  });

  await withServer(untrustedApp, async (baseUrl) => {
    const spoofedResponse = await fetch(`${baseUrl}/api/me`, {
      headers: { 'X-Forwarded-User': 'PAARLMEDIA\\Mallory' }
    });
    assert.equal(spoofedResponse.status, 401);
  });
});

test('health endpoint stays DB-free under test stubs', async () => {
  const config = loadConfig({ AUTH_MODE: 'ntlm', PORT: '3000' });
  const { app } = createApp({
    config,
    ntlmMiddleware: (_req, _res, next) => next(),
    getPool: async () => createPoolStub()
  });

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/health`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.status, 'ok');
  });
});
