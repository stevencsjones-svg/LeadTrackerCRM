'use strict';

process.env.AUTH_MODE = 'mock';
process.env.BIND_HOST = '0.0.0.0';
process.env.PORT = '3000';
process.env.AUTH_DEBUG = 'false';

const { createApp } = require('./src/app');
const { loadConfig } = require('./src/config');
const { createMockPool, createMockSqlModule, mockUsers } = require('./src/mock-db');

const config = loadConfig();
const mockPool = createMockPool();
const mockSql = createMockSqlModule(mockPool);

const { app } = createApp({
  config,
  sqlModule: mockSql,
  getPool: async () => mockPool,
  findUserByUsername: async (username) =>
    mockUsers.find(u => u.adUsername && u.adUsername.toLowerCase() === username.toLowerCase()) || null
});

app.listen(3000, '0.0.0.0', () => {
  console.log('\n  Lead Tracker CRM — MOCK MODE');
  console.log('  http://localhost:3000');
  console.log('  Logged in as: Admin Demo (Admin role) — all features enabled\n');
});
