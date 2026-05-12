'use strict';

const express = require('express');
const path = require('path');
const sql = require('mssql/msnodesqlv8');
const ntlm = require('express-ntlm');

const { createAuthCache, getAuthInspection, getRequestIdentity } = require('./auth');
const { buildDbConfig, loadConfig } = require('./config');

const AUTH_CACHE_TTL = 5 * 60 * 1000;

function createApp(options = {}) {
  const config = options.config || loadConfig();
  const sqlModule = options.sqlModule || sql;
  const ntlmMiddlewareFactory = options.ntlmMiddlewareFactory || ntlm;
  const dbConfig = options.dbConfig || buildDbConfig(config);
  const authCache = options.authCache || createAuthCache(AUTH_CACHE_TTL);

  const app = express();
  let pool;

  async function getPool() {
    if (typeof options.getPool === 'function') {
      return options.getPool();
    }

    if (pool && pool.connected) return pool;
    if (pool && !pool.connected) {
      console.log('DB pool disconnected - reconnecting...');
      try {
        await pool.close();
      } catch (_) {
        // Ignore close failures while resetting the pool.
      }
      pool = null;
    }

    pool = await sqlModule.connect(dbConfig);
    console.log('Connected to SQL Server');
    return pool;
  }

  async function findUserByUsername(username) {
    if (typeof options.findUserByUsername === 'function') {
      return options.findUserByUsername(username);
    }

    const p = await getPool();
    const result = await p.request()
      .input('adUsername', sqlModule.NVarChar, username)
      .query('SELECT id, name, email, role, adUsername FROM Users WHERE LOWER(adUsername) = @adUsername');

    return result.recordset[0] || null;
  }

  function clearAuthCache() {
    authCache.clear();
  }

  function logAuthDiagnostic(req, details = {}) {
    const inspection = details.inspection || getAuthInspection(req, config);
    const entry = {
      timestamp: new Date().toISOString(),
      method: req.method,
      path: req.originalUrl || req.path,
      remoteIpSeenByExpress: inspection.remoteIpSeenByExpress,
      reqIp: inspection.reqIp,
      reqIps: inspection.reqIps,
      socketRemoteAddress: inspection.socketRemoteAddress,
      headers: inspection.headers,
      authMode: inspection.authMode,
      proxyTrustPassed: inspection.trustedProxySource,
      trustPath: inspection.trustPath,
      identitySource: details.identitySource !== undefined ? details.identitySource : inspection.identitySource,
      rawForwardedIdentity: inspection.rawForwardedIdentity,
      normalizedUsername: details.normalizedUsername !== undefined ? details.normalizedUsername : inspection.normalizedUsername,
      finalAuthDecision: details.finalAuthDecision || 'unknown',
      reason: details.reason || inspection.failureReason || null
    };

    console.log(`[auth-diagnostic] ${JSON.stringify(entry)}`);
  }

  app.use(express.json({ limit: '10mb' }));

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  if (typeof options.preAuthMiddleware === 'function') {
    app.use(options.preAuthMiddleware);
  }

  if (config.authMode === 'ntlm') {
    app.use(options.ntlmMiddleware || ntlmMiddlewareFactory({
      domain: config.ntlmDomain,
      debug() {
        return undefined;
      }
    }));
  }

  async function requireAuth(req, res, next) {
    try {
      const inspection = getAuthInspection(req, config);
      const identity = getRequestIdentity(req, config);
      if (!identity || !identity.normalizedUsername) {
        logAuthDiagnostic(req, {
          inspection,
          identitySource: inspection.identitySource,
          finalAuthDecision: 'unauthenticated',
          reason: inspection.failureReason || (config.authMode === 'iis' ? 'missing_iis_identity_header' : 'missing_ntlm_identity')
        });
        return res.status(401).json({
          error: config.authMode === 'iis'
            ? 'Not authenticated by IIS. Confirm Windows Authentication and forwarded identity headers.'
            : 'Not authenticated. Are you on the PAARLMEDIA domain?'
        });
      }

      const cached = authCache.get(identity.normalizedUsername);
      if (cached) {
        req.user = cached;
        req.authIdentity = identity;
        return next();
      }

      const user = await findUserByUsername(identity.normalizedUsername);
      if (!user) {
        logAuthDiagnostic(req, {
          inspection,
          identitySource: inspection.identitySource,
          normalizedUsername: identity.normalizedUsername,
          finalAuthDecision: 'unauthorized',
          reason: 'user_not_found'
        });
        return res.status(403).json({
          error: `No account found for Windows user "${identity.rawUsername}". Ask an admin to add your AD username in the Team settings.`,
          adUsername: identity.rawUsername
        });
      }

      authCache.set(identity.normalizedUsername, user);
      req.user = user;
      req.authIdentity = identity;
      req.authInspection = inspection;
      next();
    } catch (err) {
      console.error('Auth error:', err.message);
      res.status(500).json({ error: 'Authentication failed. Contact your administrator.' });
    }
  }

  function requireAdmin(req, res, next) {
    if (req.user && req.user.role === 'Admin') return next();
    res.status(403).json({ error: 'Admin access required.' });
  }

  function requireManager(req, res, next) {
    if (req.user && (req.user.role === 'Admin' || req.user.role === 'Sales Owner')) return next();
    res.status(403).json({ error: 'Manager access required.' });
  }

  function safeError(res, err, context) {
    console.error(`[${context}]`, err.message);
    res.status(500).json({ error: `Something went wrong (${context}). Contact your administrator.` });
  }

  app.use('/lead-tracker.html', express.static(path.join(__dirname, '..', 'lead-tracker.html')));
  app.use('/favicon.ico', express.static(path.join(__dirname, '..', 'favicon.ico')));

  app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'lead-tracker.html'));
  });

  app.get('/api/me', requireAuth, (req, res) => {
    logAuthDiagnostic(req, {
      inspection: req.authInspection || getAuthInspection(req, config),
      identitySource: req.authIdentity && req.authIdentity.source,
      normalizedUsername: req.authIdentity && req.authIdentity.normalizedUsername,
      finalAuthDecision: 'authenticated',
      reason: 'ok'
    });
    res.json({
      loggedIn: true,
      user: {
        userId: req.user.id,
        userName: req.user.name,
        email: req.user.email,
        role: req.user.role,
        adUsername: req.user.adUsername
      },
      auth: {
        mode: config.authMode,
        source: req.authIdentity.source
      }
    });
  });

  app.get('/api/debug/auth-context', async (req, res) => {
    if (!config.authDebug) {
      return res.status(404).json({ error: 'Not found' });
    }

    const inspection = getAuthInspection(req, config);
    let wouldAuthenticate = false;
    let failureReason = inspection.failureReason;

    if (!failureReason && inspection.normalizedUsername) {
      const user = await findUserByUsername(inspection.normalizedUsername);
      wouldAuthenticate = Boolean(user);
      if (!wouldAuthenticate) {
        failureReason = 'user_not_found';
      }
    }

    res.json({
      path: req.originalUrl || req.path,
      method: req.method,
      remoteIpSeenByExpress: inspection.remoteIpSeenByExpress,
      reqIp: inspection.reqIp,
      reqIps: inspection.reqIps,
      socketRemoteAddress: inspection.socketRemoteAddress,
      headers: inspection.headers,
      authMode: inspection.authMode,
      trustedProxySource: inspection.trustedProxySource,
      trustPath: inspection.trustPath,
      identitySource: inspection.identitySource,
      rawForwardedIdentity: inspection.rawForwardedIdentity,
      normalizedUsername: inspection.normalizedUsername,
      wouldAuthenticate,
      failureReason: wouldAuthenticate ? null : failureReason
    });
  });

  app.use('/api/leads', requireAuth);
  app.use('/api/interactions', requireAuth);
  app.use('/api/clients', requireAuth);
  app.use('/api/users', requireAuth);
  app.use('/api/settings', requireAuth);
  app.use('/api/restore', requireAuth);
  app.use('/api/dashboard', requireAuth);
  app.use('/api/reports', requireAuth);

  app.get('/api/health', async (req, res) => {
    try {
      const p = await getPool();
      await p.request().query('SELECT 1 AS ok');
      res.json({ status: 'ok', db: 'connected', authMode: config.authMode });
    } catch (err) {
      console.error('[health]', err.message);
      res.status(500).json({ status: 'error', message: 'Database connection failed' });
    }
  });

  app.get('/api/leads', async (req, res) => {
    try {
      const p = await getPool();
      const request = p.request();
      let whereClause = '';

      if (req.user.role === 'Rep' || req.user.role === 'AE') {
        whereClause = 'WHERE l.salesRep = @userName';
        request.input('userName', sqlModule.NVarChar, req.user.name);
      }

      const result = await request.query(`
        SELECT l.*,
               i.id AS ixId, i.type AS ixType, i.date AS ixDate,
               i.notes AS ixNotes, i.nextFollowUp AS ixNextFollowUp, i.timestamp AS ixTimestamp
        FROM Leads l
        LEFT JOIN Interactions i ON i.leadId = l.id
        ${whereClause}
        ORDER BY l.createdDate DESC, i.timestamp ASC`);

      const leadsMap = new Map();
      for (const row of result.recordset) {
        if (!leadsMap.has(row.id)) {
          const lead = { ...row, interactions: [] };
          delete lead.ixId;
          delete lead.ixType;
          delete lead.ixDate;
          delete lead.ixNotes;
          delete lead.ixNextFollowUp;
          delete lead.ixTimestamp;
          leadsMap.set(row.id, lead);
        }
        if (row.ixId) {
          leadsMap.get(row.id).interactions.push({
            id: row.ixId,
            type: row.ixType,
            date: row.ixDate,
            notes: row.ixNotes,
            nextFollowUp: row.ixNextFollowUp,
            timestamp: row.ixTimestamp
          });
        }
      }

      res.json([...leadsMap.values()]);
    } catch (err) {
      safeError(res, err, 'GET /api/leads');
    }
  });

  app.post('/api/leads', async (req, res) => {
    try {
      const p = await getPool();
      const b = req.body;
      const result = await p.request()
        .input('client', sqlModule.NVarChar, b.client)
        .input('contactPerson', sqlModule.NVarChar, b.contactPerson)
        .input('telephone', sqlModule.NVarChar, b.telephone)
        .input('email', sqlModule.NVarChar, b.email)
        .input('physicalAddress', sqlModule.NVarChar, b.physicalAddress)
        .input('salesOwner', sqlModule.NVarChar, b.salesOwner)
        .input('salesRep', sqlModule.NVarChar, b.salesRep)
        .input('productType', sqlModule.NVarChar, b.productType)
        .input('prospectValue', sqlModule.Decimal(18, 2), Number.parseFloat(b.prospectValue) || null)
        .input('frequency', sqlModule.NVarChar, b.frequency)
        .input('quoteNo', sqlModule.NVarChar, b.quoteNo)
        .input('dateToPrint', sqlModule.Date, b.dateToPrint || null)
        .input('outcome', sqlModule.NVarChar, b.outcome || 'New Lead')
        .input('reasonIfUnsuccessful', sqlModule.NVarChar, b.reasonIfUnsuccessful)
        .input('salesComment', sqlModule.NVarChar, b.salesComment)
        .query(`INSERT INTO Leads (client, contactPerson, telephone, email, physicalAddress, salesOwner, salesRep, productType, prospectValue, frequency, quoteNo, dateToPrint, outcome, reasonIfUnsuccessful, salesComment)
                OUTPUT INSERTED.*
                VALUES (@client, @contactPerson, @telephone, @email, @physicalAddress, @salesOwner, @salesRep, @productType, @prospectValue, @frequency, @quoteNo, @dateToPrint, @outcome, @reasonIfUnsuccessful, @salesComment)`);
      res.json({ ...result.recordset[0], interactions: [] });
    } catch (err) {
      safeError(res, err, 'POST /api/leads');
    }
  });

  app.put('/api/leads/:id', async (req, res) => {
    try {
      const p = await getPool();
      const id = Number.parseInt(req.params.id, 10);
      const b = req.body;
      const allowed = ['client', 'contactPerson', 'telephone', 'email', 'physicalAddress', 'salesOwner', 'salesRep', 'productType', 'prospectValue', 'frequency', 'quoteNo', 'dateToPrint', 'outcome', 'reasonIfUnsuccessful', 'salesComment'];
      const typeMap = { prospectValue: sqlModule.Decimal(18, 2), dateToPrint: sqlModule.Date };
      const parseVal = (key, val) => {
        if (key === 'prospectValue') return Number.parseFloat(val) || null;
        if (key === 'dateToPrint') return val || null;
        return val;
      };
      const sets = [];
      const request = p.request().input('id', sqlModule.Int, id);

      for (const key of allowed) {
        if (b[key] !== undefined) {
          sets.push(`${key} = @${key}`);
          request.input(key, typeMap[key] || sqlModule.NVarChar, parseVal(key, b[key]));
        }
      }

      sets.push('lastModified = GETUTCDATE()');
      if (sets.length === 1) return res.status(400).json({ error: 'No fields to update' });

      await request.query(`UPDATE Leads SET ${sets.join(', ')} WHERE id = @id`);
      const result = await p.request().input('id2', sqlModule.Int, id).query('SELECT * FROM Leads WHERE id = @id2');
      const ixResult = await p.request().input('id3', sqlModule.Int, id).query('SELECT * FROM Interactions WHERE leadId = @id3 ORDER BY timestamp ASC');
      res.json({ ...result.recordset[0], interactions: ixResult.recordset });
    } catch (err) {
      safeError(res, err, 'PUT /api/leads/:id');
    }
  });

  app.delete('/api/leads/:id', async (req, res) => {
    try {
      const p = await getPool();
      const id = Number.parseInt(req.params.id, 10);
      await p.request().input('id', sqlModule.Int, id).query('DELETE FROM Interactions WHERE leadId = @id');
      await p.request().input('id2', sqlModule.Int, id).query('DELETE FROM Leads WHERE id = @id2');
      res.json({ ok: true });
    } catch (err) {
      safeError(res, err, 'DELETE /api/leads/:id');
    }
  });

  app.post('/api/leads/:id/interactions', async (req, res) => {
    try {
      const p = await getPool();
      const leadId = Number.parseInt(req.params.id, 10);
      const b = req.body;
      const result = await p.request()
        .input('leadId', sqlModule.Int, leadId)
        .input('type', sqlModule.NVarChar, b.type)
        .input('date', sqlModule.Date, b.date || null)
        .input('notes', sqlModule.NVarChar, b.notes)
        .input('nextFollowUp', sqlModule.Date, b.nextFollowUp || null)
        .query(`INSERT INTO Interactions (leadId, type, date, notes, nextFollowUp)
                OUTPUT INSERTED.*
                VALUES (@leadId, @type, @date, @notes, @nextFollowUp)`);
      await p.request().input('id', sqlModule.Int, leadId).query('UPDATE Leads SET lastModified = GETUTCDATE() WHERE id = @id');
      res.json(result.recordset[0]);
    } catch (err) {
      safeError(res, err, 'POST /api/leads/:id/interactions');
    }
  });

  app.put('/api/interactions/:id', async (req, res) => {
    try {
      const p = await getPool();
      const id = Number.parseInt(req.params.id, 10);
      const b = req.body;
      await p.request()
        .input('id', sqlModule.Int, id)
        .input('type', sqlModule.NVarChar, b.type)
        .input('date', sqlModule.Date, b.date || null)
        .input('notes', sqlModule.NVarChar, b.notes)
        .input('nextFollowUp', sqlModule.Date, b.nextFollowUp || null)
        .query('UPDATE Interactions SET type=@type, date=@date, notes=@notes, nextFollowUp=@nextFollowUp WHERE id=@id');
      const result = await p.request().input('id2', sqlModule.Int, id).query('SELECT * FROM Interactions WHERE id=@id2');
      if (result.recordset[0]) {
        await p.request().input('lid', sqlModule.Int, result.recordset[0].leadId).query('UPDATE Leads SET lastModified = GETUTCDATE() WHERE id = @lid');
      }
      res.json(result.recordset[0]);
    } catch (err) {
      safeError(res, err, 'PUT /api/interactions/:id');
    }
  });

  app.delete('/api/interactions/:id', async (req, res) => {
    try {
      const p = await getPool();
      const id = Number.parseInt(req.params.id, 10);
      const ix = await p.request().input('id', sqlModule.Int, id).query('SELECT leadId FROM Interactions WHERE id=@id');
      await p.request().input('id2', sqlModule.Int, id).query('DELETE FROM Interactions WHERE id=@id2');
      if (ix.recordset[0]) {
        await p.request().input('lid', sqlModule.Int, ix.recordset[0].leadId).query('UPDATE Leads SET lastModified = GETUTCDATE() WHERE id = @lid');
      }
      res.json({ ok: true });
    } catch (err) {
      safeError(res, err, 'DELETE /api/interactions/:id');
    }
  });

  app.get('/api/clients', async (req, res) => {
    try {
      const p = await getPool();
      const result = await p.request().query('SELECT * FROM Clients ORDER BY name');
      res.json(result.recordset);
    } catch (err) {
      safeError(res, err, 'GET /api/clients');
    }
  });

  app.post('/api/clients', requireAuth, async (req, res) => {
    try {
      const p = await getPool();
      const b = req.body;
      const result = await p.request()
        .input('name', sqlModule.NVarChar, b.name)
        .input('address', sqlModule.NVarChar, b.address)
        .input('telephone', sqlModule.NVarChar, b.telephone)
        .input('email', sqlModule.NVarChar, b.email)
        .input('contactPerson', sqlModule.NVarChar, b.contactPerson)
        .query(`INSERT INTO Clients (name, address, telephone, email, contactPerson)
                OUTPUT INSERTED.*
                VALUES (@name, @address, @telephone, @email, @contactPerson)`);
      res.json(result.recordset[0]);
    } catch (err) {
      safeError(res, err, 'POST /api/clients');
    }
  });

  app.put('/api/clients/:id', requireManager, async (req, res) => {
    try {
      const p = await getPool();
      const id = Number.parseInt(req.params.id, 10);
      const b = req.body;
      await p.request()
        .input('id', sqlModule.Int, id)
        .input('name', sqlModule.NVarChar, b.name)
        .input('address', sqlModule.NVarChar, b.address)
        .input('telephone', sqlModule.NVarChar, b.telephone)
        .input('email', sqlModule.NVarChar, b.email)
        .input('contactPerson', sqlModule.NVarChar, b.contactPerson)
        .query('UPDATE Clients SET name=@name, address=@address, telephone=@telephone, email=@email, contactPerson=@contactPerson WHERE id=@id');
      const result = await p.request().input('id2', sqlModule.Int, id).query('SELECT * FROM Clients WHERE id = @id2');
      res.json(result.recordset[0]);
    } catch (err) {
      safeError(res, err, 'PUT /api/clients/:id');
    }
  });

  app.delete('/api/clients/:id', requireAdmin, async (req, res) => {
    try {
      const p = await getPool();
      await p.request().input('id', sqlModule.Int, Number.parseInt(req.params.id, 10)).query('DELETE FROM Clients WHERE id = @id');
      res.json({ ok: true });
    } catch (err) {
      safeError(res, err, 'DELETE /api/clients/:id');
    }
  });

  app.get('/api/users', async (req, res) => {
    try {
      const p = await getPool();
      const result = await p.request().query('SELECT id, name, email, role, adUsername, createdAt FROM Users ORDER BY name');
      res.json(result.recordset);
    } catch (err) {
      safeError(res, err, 'GET /api/users');
    }
  });

  app.post('/api/users', requireAdmin, async (req, res) => {
    try {
      const p = await getPool();
      const b = req.body;
      const result = await p.request()
        .input('name', sqlModule.NVarChar, b.name)
        .input('email', sqlModule.NVarChar, b.email)
        .input('role', sqlModule.NVarChar, b.role)
        .input('adUsername', sqlModule.NVarChar, b.adUsername || null)
        .query('INSERT INTO Users (name, email, role, adUsername) OUTPUT INSERTED.id, INSERTED.name, INSERTED.email, INSERTED.role, INSERTED.adUsername, INSERTED.createdAt VALUES (@name, @email, @role, @adUsername)');
      const user = result.recordset[0];
      console.log(`New user created: ${b.name} (AD: ${b.adUsername || 'not set'})`);
      clearAuthCache();
      res.json(user);
    } catch (err) {
      safeError(res, err, 'POST /api/users');
    }
  });

  app.put('/api/users/:id', requireAdmin, async (req, res) => {
    try {
      const p = await getPool();
      const b = req.body;
      const id = Number.parseInt(req.params.id, 10);
      await p.request()
        .input('id', sqlModule.Int, id)
        .input('name', sqlModule.NVarChar, b.name)
        .input('email', sqlModule.NVarChar, b.email)
        .input('role', sqlModule.NVarChar, b.role)
        .input('adUsername', sqlModule.NVarChar, b.adUsername || null)
        .query('UPDATE Users SET name=@name, email=@email, role=@role, adUsername=@adUsername WHERE id=@id');
      const result = await p.request().input('id2', sqlModule.Int, id).query('SELECT id, name, email, role, adUsername, createdAt FROM Users WHERE id = @id2');
      clearAuthCache();
      res.json(result.recordset[0]);
    } catch (err) {
      safeError(res, err, 'PUT /api/users/:id');
    }
  });

  app.delete('/api/users/:id', requireAdmin, async (req, res) => {
    try {
      const p = await getPool();
      await p.request().input('id', sqlModule.Int, Number.parseInt(req.params.id, 10)).query('DELETE FROM Users WHERE id = @id');
      clearAuthCache();
      res.json({ ok: true });
    } catch (err) {
      safeError(res, err, 'DELETE /api/users/:id');
    }
  });

  app.get('/api/settings', async (req, res) => {
    try {
      const p = await getPool();
      const result = await p.request().query('SELECT [key], value FROM Settings');
      const obj = {};
      for (const row of result.recordset) {
        try {
          obj[row.key] = JSON.parse(row.value);
        } catch {
          obj[row.key] = row.value;
        }
      }
      res.json(obj);
    } catch (err) {
      safeError(res, err, 'GET /api/settings');
    }
  });

  app.put('/api/settings/:key', requireAdmin, async (req, res) => {
    try {
      const p = await getPool();
      const key = req.params.key;
      const value = JSON.stringify(req.body.value);
      await p.request()
        .input('key', sqlModule.NVarChar, key)
        .input('value', sqlModule.NVarChar, value)
        .query(`IF EXISTS (SELECT 1 FROM Settings WHERE [key]=@key)
                    UPDATE Settings SET value=@value WHERE [key]=@key
                ELSE
                    INSERT INTO Settings ([key], value) VALUES (@key, @value)`);
      res.json({ ok: true });
    } catch (err) {
      safeError(res, err, 'PUT /api/settings/:key');
    }
  });

  app.post('/api/restore', requireAdmin, async (req, res) => {
    try {
      const p = await getPool();
      const data = req.body;
      if (!data.leads || !data.version) return res.status(400).json({ error: 'Invalid backup file' });

      const tx = new sqlModule.Transaction(p);
      await tx.begin();
      try {
        await tx.request().query('DELETE FROM Interactions');
        await tx.request().query('DELETE FROM Leads');
        await tx.request().query('DELETE FROM Clients');

        if (data.clients) {
          for (const c of data.clients) {
            await tx.request()
              .input('name', sqlModule.NVarChar, c.name)
              .input('address', sqlModule.NVarChar, c.address)
              .input('telephone', sqlModule.NVarChar, c.telephone)
              .input('email', sqlModule.NVarChar, c.email)
              .input('contactPerson', sqlModule.NVarChar, c.contactPerson)
              .query('INSERT INTO Clients (name, address, telephone, email, contactPerson) VALUES (@name, @address, @telephone, @email, @contactPerson)');
          }
        }

        if (data.leads) {
          for (const l of data.leads) {
            const lr = await tx.request()
              .input('client', sqlModule.NVarChar, l.client)
              .input('contactPerson', sqlModule.NVarChar, l.contactPerson)
              .input('telephone', sqlModule.NVarChar, l.telephone)
              .input('email', sqlModule.NVarChar, l.email)
              .input('physicalAddress', sqlModule.NVarChar, l.physicalAddress)
              .input('salesOwner', sqlModule.NVarChar, l.salesOwner)
              .input('salesRep', sqlModule.NVarChar, l.salesRep)
              .input('productType', sqlModule.NVarChar, l.productType)
              .input('prospectValue', sqlModule.Decimal(18, 2), Number.parseFloat(l.prospectValue) || null)
              .input('frequency', sqlModule.NVarChar, l.frequency)
              .input('quoteNo', sqlModule.NVarChar, l.quoteNo)
              .input('dateToPrint', sqlModule.Date, l.dateToPrint || null)
              .input('outcome', sqlModule.NVarChar, l.outcome || 'New Lead')
              .input('reasonIfUnsuccessful', sqlModule.NVarChar, l.reasonIfUnsuccessful)
              .input('salesComment', sqlModule.NVarChar, l.salesComment)
              .input('createdDate', sqlModule.NVarChar, l.createdDate)
              .input('lastModified', sqlModule.NVarChar, l.lastModified)
              .query(`INSERT INTO Leads (client, contactPerson, telephone, email, physicalAddress, salesOwner, salesRep, productType, prospectValue, frequency, quoteNo, dateToPrint, outcome, reasonIfUnsuccessful, salesComment, createdDate, lastModified)
                      OUTPUT INSERTED.id
                      VALUES (@client, @contactPerson, @telephone, @email, @physicalAddress, @salesOwner, @salesRep, @productType, @prospectValue, @frequency, @quoteNo, @dateToPrint, @outcome, @reasonIfUnsuccessful, @salesComment,
                              CASE WHEN @createdDate IS NOT NULL THEN TRY_CAST(@createdDate AS DATETIME2) ELSE GETUTCDATE() END,
                              CASE WHEN @lastModified IS NOT NULL THEN TRY_CAST(@lastModified AS DATETIME2) ELSE NULL END)`);
            const newLeadId = lr.recordset[0].id;
            if (l.interactions && l.interactions.length > 0) {
              for (const ix of l.interactions) {
                await tx.request()
                  .input('leadId', sqlModule.Int, newLeadId)
                  .input('type', sqlModule.NVarChar, ix.type)
                  .input('date', sqlModule.Date, ix.date || null)
                  .input('notes', sqlModule.NVarChar, ix.notes)
                  .input('nextFollowUp', sqlModule.Date, ix.nextFollowUp || null)
                  .input('timestamp', sqlModule.NVarChar, ix.timestamp)
                  .query('INSERT INTO Interactions (leadId, type, date, notes, nextFollowUp, timestamp) VALUES (@leadId, @type, @date, @notes, @nextFollowUp, CASE WHEN @timestamp IS NOT NULL THEN TRY_CAST(@timestamp AS DATETIME2) ELSE GETUTCDATE() END)');
              }
            }
          }
        }

        const upsertSetting = 'IF EXISTS (SELECT 1 FROM Settings WHERE [key]=@k) UPDATE Settings SET value=@v WHERE [key]=@k ELSE INSERT INTO Settings ([key], value) VALUES (@k, @v)';
        if (data.productTypes) await tx.request().input('k', sqlModule.NVarChar, 'productTypes').input('v', sqlModule.NVarChar, JSON.stringify(data.productTypes)).query(upsertSetting);
        if (data.outcomes) await tx.request().input('k', sqlModule.NVarChar, 'outcomes').input('v', sqlModule.NVarChar, JSON.stringify(data.outcomes)).query(upsertSetting);
        if (data.lossReasons) await tx.request().input('k', sqlModule.NVarChar, 'lossReasons').input('v', sqlModule.NVarChar, JSON.stringify(data.lossReasons)).query(upsertSetting);
        if (data.frequencyOptions) await tx.request().input('k', sqlModule.NVarChar, 'frequencyOptions').input('v', sqlModule.NVarChar, JSON.stringify(data.frequencyOptions)).query(upsertSetting);

        await tx.commit();
        res.json({ ok: true, leadsRestored: data.leads.length });
      } catch (innerErr) {
        await tx.rollback();
        throw innerErr;
      }
    } catch (err) {
      safeError(res, err, 'POST /api/restore');
    }
  });

  app.patch('/api/leads/bulk-status', requireManager, async (req, res) => {
    try {
      const p = await getPool();
      const { leadIds, newStatus } = req.body;
      if (!leadIds || !leadIds.length || !newStatus) {
        return res.status(400).json({ error: 'leadIds and newStatus required' });
      }
      const request = p.request().input('status', sqlModule.NVarChar, newStatus);
      const idParams = leadIds.map((id, index) => {
        request.input(`id${index}`, sqlModule.Int, id);
        return `@id${index}`;
      });
      await request.query(`UPDATE Leads SET outcome = @status, lastModified = GETUTCDATE() WHERE id IN (${idParams.join(',')})`);
      res.json({ ok: true, updated: leadIds.length });
    } catch (err) {
      safeError(res, err, 'PATCH /api/leads/bulk-status');
    }
  });

  app.get('/api/dashboard/kpis', async (req, res) => {
    if (req.user.role !== 'Admin' && req.user.role !== 'Sales Owner') {
      return res.status(403).json({ error: 'Not authorised' });
    }

    try {
      const p = await getPool();
      const [pipeline, byStage, conversion, activeReps, staleLeads] = await Promise.all([
        p.request().query(`SELECT ISNULL(SUM(prospectValue),0) AS total FROM Leads WHERE outcome NOT IN ('Won','Lost','Delivered','Cancelled')`),
        p.request().query(`SELECT outcome, COUNT(*) AS cnt, ISNULL(SUM(prospectValue),0) AS val FROM Leads GROUP BY outcome`),
        p.request().query(`SELECT
            COUNT(CASE WHEN outcome='Won' AND lastModified >= DATEADD(MONTH, DATEDIFF(MONTH,0,GETUTCDATE()),0) THEN 1 END) AS wonMTD,
            COUNT(CASE WHEN outcome IN ('Won','Lost') AND lastModified >= DATEADD(MONTH, DATEDIFF(MONTH,0,GETUTCDATE()),0) THEN 1 END) AS closedMTD
            FROM Leads`),
        p.request().query(`SELECT TOP 5 l.salesRep, COUNT(i.id) AS ixCount
            FROM Interactions i JOIN Leads l ON i.leadId = l.id
            WHERE i.timestamp >= DATEADD(DAY,-30,GETUTCDATE())
            GROUP BY l.salesRep ORDER BY ixCount DESC`),
        p.request().query(`SELECT COUNT(*) AS cnt FROM Leads l
            WHERE outcome NOT IN ('Won','Lost','Delivered','Cancelled')
            AND NOT EXISTS (SELECT 1 FROM Interactions i WHERE i.leadId = l.id AND i.timestamp >= DATEADD(DAY,-14,GETUTCDATE()))`)
      ]);
      res.json({
        pipelineValue: pipeline.recordset[0].total,
        byStage: byStage.recordset,
        wonMTD: conversion.recordset[0].wonMTD,
        closedMTD: conversion.recordset[0].closedMTD,
        activeReps: activeReps.recordset,
        staleLeadCount: staleLeads.recordset[0].cnt
      });
    } catch (err) {
      safeError(res, err, 'GET /api/dashboard/kpis');
    }
  });

  app.get('/api/reports/rep-performance', async (req, res) => {
    if (req.user.role !== 'Admin' && req.user.role !== 'Sales Owner') {
      return res.status(403).json({ error: 'Not authorised' });
    }

    try {
      const p = await getPool();
      const days = Number.parseInt(req.query.days, 10) || 30;
      const result = await p.request().input('days', sqlModule.Int, days).query(`
        SELECT
            u.name AS rep,
            COUNT(DISTINCT CASE WHEN l.outcome NOT IN ('Won','Lost','Delivered','Cancelled') THEN l.id END) AS activeLeads,
            COUNT(DISTINCT CASE WHEN i.timestamp >= DATEADD(DAY,-@days,GETUTCDATE()) THEN i.id END) AS interactions,
            ISNULL(SUM(DISTINCT CASE WHEN l.outcome NOT IN ('Won','Lost','Delivered','Cancelled') THEN l.prospectValue END),0) AS pipelineValue,
            COUNT(DISTINCT CASE WHEN l.outcome='Won' AND l.lastModified >= DATEADD(MONTH, DATEDIFF(MONTH,0,GETUTCDATE()),0) THEN l.id END) AS wonMTD,
            COUNT(DISTINCT CASE WHEN l.outcome IN ('Won','Lost') AND l.lastModified >= DATEADD(MONTH, DATEDIFF(MONTH,0,GETUTCDATE()),0) THEN l.id END) AS closedMTD
        FROM Users u
        LEFT JOIN Leads l ON l.salesRep = u.name
        LEFT JOIN Interactions i ON i.leadId = l.id
        WHERE u.role IN ('Rep','AE')
        GROUP BY u.name
        ORDER BY interactions DESC`);
      res.json(result.recordset);
    } catch (err) {
      safeError(res, err, 'GET /api/reports/rep-performance');
    }
  });

  return {
    app,
    clearAuthCache,
    config,
    getPool
  };
}

module.exports = {
  createApp
};
