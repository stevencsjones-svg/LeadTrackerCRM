// ============================================
// Lead Tracker CRM — API Server (with AD Auth)
// ============================================

const express      = require('express');
const sql          = require('mssql/msnodesqlv8');
const path         = require('path');
const ntlm         = require('express-ntlm');

const app  = express();
const PORT = 3000;

// ─── DATABASE CONNECTION (Windows Auth) ──────────────────

const DB_CONFIG = {
  connectionString: `
    Driver={ODBC Driver 18 for SQL Server};
    Server=VIEWPOINT-DB-DEV;
    Database=LeadTrackerCRM;
    Trusted_Connection=Yes;
    TrustServerCertificate=Yes;
  `,
  options: {
    encrypt: false
  }
};

// ──────────────────────────────────────────────────────────
let pool;

async function getPool() {
    if (pool && pool.connected) return pool;
    if (pool && !pool.connected) {
        console.log('DB pool disconnected — reconnecting...');
        try { await pool.close(); } catch (_) {}
        pool = null;
    }
    pool = await sql.connect(DB_CONFIG);
    console.log('Connected to SQL Server');
    return pool;
}

// ─── Middleware ───────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));

// ─── Security Headers ────────────────────────────────────
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
});

// ─── NTLM Authentication ────────────────────────────────
// This automatically identifies the Windows user from the browser.
// No password prompt — the browser sends credentials transparently.
app.use(ntlm({
    domain: 'PAARLMEDIA',
    // domaincontroller is null = skip AD validation, just trust the NTLM handshake
    debug: function() {
        var args = Array.prototype.slice.apply(arguments);
        // Uncomment to see NTLM debug info:
        // console.log.apply(null, args);
    }
}));

// ─── Auth Cache (avoids DB lookup on every request) ─────
// NOTE: This cache is process-local. In a multi-instance deployment,
// clearAuthCache() will only affect the current process. If running
// multiple Node instances, replace this Map with a shared cache (e.g. Redis).
const authCache = new Map(); // key: lowercase username, value: { user, expires }
const AUTH_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

function getCachedUser(username) {
    const entry = authCache.get(username);
    if (entry && entry.expires > Date.now()) return entry.user;
    if (entry) authCache.delete(username);
    return null;
}

function setCachedUser(username, user) {
    authCache.set(username, { user, expires: Date.now() + AUTH_CACHE_TTL });
}

// Call this when users are edited/deleted to keep cache fresh
function clearAuthCache() { authCache.clear(); }

// Auth middleware — looks up the NTLM user in the Users table
async function requireAuth(req, res, next) {
    try {
        const ntlmUser = req.ntlm && req.ntlm.UserName;
        if (!ntlmUser) {
            return res.status(401).json({ error: 'Not authenticated. Are you on the PAARLMEDIA domain?' });
        }

        const username = ntlmUser.toLowerCase();

        // Check cache first
        const cached = getCachedUser(username);
        if (cached) { req.user = cached; return next(); }

        // Cache miss — query DB
        const p = await getPool();
        const result = await p.request()
            .input('adUsername', sql.NVarChar, username)
            .query('SELECT id, name, email, role, adUsername FROM Users WHERE LOWER(adUsername) = @adUsername');

        if (result.recordset.length === 0) {
            return res.status(403).json({
                error: `No account found for Windows user "${ntlmUser}". Ask an admin to add your AD username in the Team settings.`,
                adUsername: ntlmUser
            });
        }

        const user = result.recordset[0];
        setCachedUser(username, user);
        req.user = user;
        next();
    } catch (err) {
        console.error('Auth error:', err.message);
        res.status(500).json({ error: 'Authentication failed. Contact your administrator.' });
    }
}

// Admin-only middleware — blocks non-Admin users
function requireAdmin(req, res, next) {
    if (req.user && req.user.role === 'Admin') return next();
    res.status(403).json({ error: 'Admin access required.' });
}

// Manager middleware — allows Admin and Sales Owner
function requireManager(req, res, next) {
    if (req.user && (req.user.role === 'Admin' || req.user.role === 'Sales Owner')) return next();
    res.status(403).json({ error: 'Manager access required.' });
}

// Safe error response — never leaks internal details to the browser
function safeError(res, err, context) {
    console.error(`[${context}]`, err.message);
    res.status(500).json({ error: `Something went wrong (${context}). Contact your administrator.` });
}

// ─── Serve the frontend (no auth needed for the HTML file itself) ───
app.use('/lead-tracker.html', express.static(path.join(__dirname, 'lead-tracker.html')));
app.use('/favicon.ico', express.static(path.join(__dirname, 'favicon.ico')));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'lead-tracker.html'));
});

// =========================================================
// AUTH ENDPOINTS
// =========================================================

// GET /api/me — returns the current Windows user's profile
app.get('/api/me', requireAuth, (req, res) => {
    res.json({
        loggedIn: true,
        user: {
            userId: req.user.id,
            userName: req.user.name,
            email: req.user.email,
            role: req.user.role,
            adUsername: req.user.adUsername
        }
    });
});

// =========================================================
// ALL API ROUTES BELOW REQUIRE AUTH
// =========================================================
app.use('/api/leads',        requireAuth);
app.use('/api/interactions', requireAuth);
app.use('/api/clients',      requireAuth);
app.use('/api/users',        requireAuth);
app.use('/api/settings',     requireAuth);
app.use('/api/restore',      requireAuth);
app.use('/api/dashboard',    requireAuth);
app.use('/api/reports',      requireAuth);

// ─── HEALTH CHECK (no auth) ─────────────────────────────
app.get('/api/health', async (req, res) => {
    try {
        const p = await getPool();
        await p.request().query('SELECT 1 AS ok');
        res.json({ status: 'ok', db: 'connected' });
    } catch (err) {
        console.error('[health]', err.message);
        res.status(500).json({ status: 'error', message: 'Database connection failed' });
    }
});

// =========================================================
// LEADS
// =========================================================

app.get('/api/leads', async (req, res) => {
    try {
        const p = await getPool();
        const request = p.request();
        let whereClause = '';

        // Role-based data filtering
        if (req.user.role === 'Rep' || req.user.role === 'AE') {
            whereClause = 'WHERE l.salesRep = @userName';
            request.input('userName', sql.NVarChar, req.user.name);
        }
        // Sales Owner and Admin: no filter — see all leads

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
                // Remove the ix* join columns from the lead object
                delete lead.ixId; delete lead.ixType; delete lead.ixDate;
                delete lead.ixNotes; delete lead.ixNextFollowUp; delete lead.ixTimestamp;
                leadsMap.set(row.id, lead);
            }
            if (row.ixId) {
                leadsMap.get(row.id).interactions.push({
                    id: row.ixId, type: row.ixType, date: row.ixDate,
                    notes: row.ixNotes, nextFollowUp: row.ixNextFollowUp, timestamp: row.ixTimestamp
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
            .input('client',               sql.NVarChar, b.client)
            .input('contactPerson',        sql.NVarChar, b.contactPerson)
            .input('telephone',            sql.NVarChar, b.telephone)
            .input('email',                sql.NVarChar, b.email)
            .input('physicalAddress',      sql.NVarChar, b.physicalAddress)
            .input('salesOwner',           sql.NVarChar, b.salesOwner)
            .input('salesRep',             sql.NVarChar, b.salesRep)
            .input('productType',          sql.NVarChar, b.productType)
            .input('prospectValue',        sql.Decimal(18,2), parseFloat(b.prospectValue) || null)
            .input('frequency',            sql.NVarChar, b.frequency)
            .input('quoteNo',              sql.NVarChar, b.quoteNo)
            .input('dateToPrint',          sql.Date, b.dateToPrint || null)
            .input('outcome',              sql.NVarChar, b.outcome || 'New Lead')
            .input('reasonIfUnsuccessful', sql.NVarChar, b.reasonIfUnsuccessful)
            .input('salesComment',         sql.NVarChar, b.salesComment)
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
        const id = parseInt(req.params.id);
        const b = req.body;
        const allowed = ['client','contactPerson','telephone','email','physicalAddress','salesOwner','salesRep','productType','prospectValue','frequency','quoteNo','dateToPrint','outcome','reasonIfUnsuccessful','salesComment'];
        const typeMap = { prospectValue: sql.Decimal(18,2), dateToPrint: sql.Date };
        const parseVal = (key, val) => {
            if (key === 'prospectValue') return parseFloat(val) || null;
            if (key === 'dateToPrint') return val || null;
            return val;
        };
        const sets = [];
        const request = p.request().input('id', sql.Int, id);
        for (const key of allowed) {
            if (b[key] !== undefined) {
                sets.push(`${key} = @${key}`);
                request.input(key, typeMap[key] || sql.NVarChar, parseVal(key, b[key]));
            }
        }
        sets.push('lastModified = GETUTCDATE()');
        if (sets.length === 1) return res.status(400).json({ error: 'No fields to update' });
        await request.query(`UPDATE Leads SET ${sets.join(', ')} WHERE id = @id`);
        const result = await p.request().input('id2', sql.Int, id).query('SELECT * FROM Leads WHERE id = @id2');
        const ixResult = await p.request().input('id3', sql.Int, id).query('SELECT * FROM Interactions WHERE leadId = @id3 ORDER BY timestamp ASC');
        res.json({ ...result.recordset[0], interactions: ixResult.recordset });
    } catch (err) {
        safeError(res, err, 'PUT /api/leads/:id');
    }
});

app.delete('/api/leads/:id', async (req, res) => {
    try {
        const p = await getPool();
        const id = parseInt(req.params.id);
        // Delete interactions first to avoid orphaned rows
        await p.request().input('id', sql.Int, id).query('DELETE FROM Interactions WHERE leadId = @id');
        await p.request().input('id2', sql.Int, id).query('DELETE FROM Leads WHERE id = @id2');
        res.json({ ok: true });
    } catch (err) {
        safeError(res, err, 'DELETE /api/leads/:id');
    }
});

// =========================================================
// INTERACTIONS
// =========================================================

app.post('/api/leads/:id/interactions', async (req, res) => {
    try {
        const p = await getPool();
        const leadId = parseInt(req.params.id);
        const b = req.body;
        const result = await p.request()
            .input('leadId',       sql.Int,     leadId)
            .input('type',         sql.NVarChar, b.type)
            .input('date',         sql.Date, b.date || null)
            .input('notes',        sql.NVarChar, b.notes)
            .input('nextFollowUp', sql.Date, b.nextFollowUp || null)
            .query(`INSERT INTO Interactions (leadId, type, date, notes, nextFollowUp)
                    OUTPUT INSERTED.*
                    VALUES (@leadId, @type, @date, @notes, @nextFollowUp)`);
        await p.request().input('id', sql.Int, leadId).query('UPDATE Leads SET lastModified = GETUTCDATE() WHERE id = @id');
        res.json(result.recordset[0]);
    } catch (err) {
        safeError(res, err, 'POST /api/leads/:id/interactions');
    }
});

app.put('/api/interactions/:id', async (req, res) => {
    try {
        const p = await getPool();
        const id = parseInt(req.params.id);
        const b = req.body;
        await p.request()
            .input('id',           sql.Int,     id)
            .input('type',         sql.NVarChar, b.type)
            .input('date',         sql.Date, b.date || null)
            .input('notes',        sql.NVarChar, b.notes)
            .input('nextFollowUp', sql.Date, b.nextFollowUp || null)
            .query('UPDATE Interactions SET type=@type, date=@date, notes=@notes, nextFollowUp=@nextFollowUp WHERE id=@id');
        const result = await p.request().input('id2', sql.Int, id).query('SELECT * FROM Interactions WHERE id=@id2');
        // Touch the parent lead's lastModified
        if (result.recordset[0]) {
            await p.request().input('lid', sql.Int, result.recordset[0].leadId).query('UPDATE Leads SET lastModified = GETUTCDATE() WHERE id = @lid');
        }
        res.json(result.recordset[0]);
    } catch (err) {
        safeError(res, err, 'PUT /api/interactions/:id');
    }
});

app.delete('/api/interactions/:id', async (req, res) => {
    try {
        const p = await getPool();
        const id = parseInt(req.params.id);
        // Get the leadId before deleting so we can update lastModified
        const ix = await p.request().input('id', sql.Int, id).query('SELECT leadId FROM Interactions WHERE id=@id');
        await p.request().input('id2', sql.Int, id).query('DELETE FROM Interactions WHERE id=@id2');
        if (ix.recordset[0]) {
            await p.request().input('lid', sql.Int, ix.recordset[0].leadId).query('UPDATE Leads SET lastModified = GETUTCDATE() WHERE id = @lid');
        }
        res.json({ ok: true });
    } catch (err) {
        safeError(res, err, 'DELETE /api/interactions/:id');
    }
});

// =========================================================
// CLIENTS
// =========================================================

app.get('/api/clients', async (req, res) => {
    try {
        const p = await getPool();
        const result = await p.request().query('SELECT * FROM Clients ORDER BY name');
        res.json(result.recordset);
    } catch (err) {
        safeError(res, err, 'GET /api/clients');
    }
});

app.post('/api/clients', requireAdmin, async (req, res) => {
    try {
        const p = await getPool();
        const b = req.body;
        const result = await p.request()
            .input('name',          sql.NVarChar, b.name)
            .input('address',       sql.NVarChar, b.address)
            .input('telephone',     sql.NVarChar, b.telephone)
            .input('email',         sql.NVarChar, b.email)
            .input('contactPerson', sql.NVarChar, b.contactPerson)
            .query(`INSERT INTO Clients (name, address, telephone, email, contactPerson)
                    OUTPUT INSERTED.*
                    VALUES (@name, @address, @telephone, @email, @contactPerson)`);
        res.json(result.recordset[0]);
    } catch (err) {
        safeError(res, err, 'POST /api/clients');
    }
});

app.put('/api/clients/:id', requireAdmin, async (req, res) => {
    try {
        const p = await getPool();
        const id = parseInt(req.params.id);
        const b = req.body;
        await p.request()
            .input('id', sql.Int, id)
            .input('name',          sql.NVarChar, b.name)
            .input('address',       sql.NVarChar, b.address)
            .input('telephone',     sql.NVarChar, b.telephone)
            .input('email',         sql.NVarChar, b.email)
            .input('contactPerson', sql.NVarChar, b.contactPerson)
            .query(`UPDATE Clients SET name=@name, address=@address, telephone=@telephone, email=@email, contactPerson=@contactPerson WHERE id=@id`);
        const result = await p.request().input('id2', sql.Int, id).query('SELECT * FROM Clients WHERE id = @id2');
        res.json(result.recordset[0]);
    } catch (err) {
        safeError(res, err, 'PUT /api/clients/:id');
    }
});

app.delete('/api/clients/:id', requireAdmin, async (req, res) => {
    try {
        const p = await getPool();
        await p.request().input('id', sql.Int, parseInt(req.params.id)).query('DELETE FROM Clients WHERE id = @id');
        res.json({ ok: true });
    } catch (err) {
        safeError(res, err, 'DELETE /api/clients/:id');
    }
});

// =========================================================
// USERS (with adUsername management)
// =========================================================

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
            .input('name',       sql.NVarChar, b.name)
            .input('email',      sql.NVarChar, b.email)
            .input('role',       sql.NVarChar, b.role)
            .input('adUsername', sql.NVarChar, b.adUsername || null)
            .query(`INSERT INTO Users (name, email, role, adUsername) OUTPUT INSERTED.id, INSERTED.name, INSERTED.email, INSERTED.role, INSERTED.adUsername, INSERTED.createdAt VALUES (@name, @email, @role, @adUsername)`);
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
        await p.request()
            .input('id',         sql.Int,     parseInt(req.params.id))
            .input('name',       sql.NVarChar, b.name)
            .input('email',      sql.NVarChar, b.email)
            .input('role',       sql.NVarChar, b.role)
            .input('adUsername', sql.NVarChar, b.adUsername || null)
            .query('UPDATE Users SET name=@name, email=@email, role=@role, adUsername=@adUsername WHERE id=@id');
        const result = await p.request().input('id2', sql.Int, parseInt(req.params.id)).query('SELECT id, name, email, role, adUsername, createdAt FROM Users WHERE id = @id2');
        clearAuthCache();
        res.json(result.recordset[0]);
    } catch (err) {
        safeError(res, err, 'PUT /api/users/:id');
    }
});

app.delete('/api/users/:id', requireAdmin, async (req, res) => {
    try {
        const p = await getPool();
        await p.request().input('id', sql.Int, parseInt(req.params.id)).query('DELETE FROM Users WHERE id = @id');
        clearAuthCache();
        res.json({ ok: true });
    } catch (err) {
        safeError(res, err, 'DELETE /api/users/:id');
    }
});

// =========================================================
// SETTINGS
// =========================================================

app.get('/api/settings', async (req, res) => {
    try {
        const p = await getPool();
        const result = await p.request().query('SELECT [key], value FROM Settings');
        const obj = {};
        for (const row of result.recordset) {
            try { obj[row.key] = JSON.parse(row.value); } catch { obj[row.key] = row.value; }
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
            .input('key',   sql.NVarChar, key)
            .input('value', sql.NVarChar, value)
            .query(`IF EXISTS (SELECT 1 FROM Settings WHERE [key]=@key)
                        UPDATE Settings SET value=@value WHERE [key]=@key
                    ELSE
                        INSERT INTO Settings ([key], value) VALUES (@key, @value)`);
        res.json({ ok: true });
    } catch (err) {
        safeError(res, err, 'PUT /api/settings/:key');
    }
});

// =========================================================
// BULK RESTORE
// =========================================================

app.post('/api/restore', requireAdmin, async (req, res) => {
    try {
        const p = await getPool();
        const data = req.body;
        if (!data.leads || !data.version) return res.status(400).json({ error: 'Invalid backup file' });

        const tx = new sql.Transaction(p);
        await tx.begin();
        try {
            await tx.request().query('DELETE FROM Interactions');
            await tx.request().query('DELETE FROM Leads');
            await tx.request().query('DELETE FROM Clients');

            if (data.clients) {
                for (const c of data.clients) {
                    await tx.request()
                        .input('name', sql.NVarChar, c.name).input('address', sql.NVarChar, c.address)
                        .input('telephone', sql.NVarChar, c.telephone).input('email', sql.NVarChar, c.email)
                        .input('contactPerson', sql.NVarChar, c.contactPerson)
                        .query('INSERT INTO Clients (name, address, telephone, email, contactPerson) VALUES (@name, @address, @telephone, @email, @contactPerson)');
                }
            }

            if (data.leads) {
                for (const l of data.leads) {
                    const lr = await tx.request()
                        .input('client', sql.NVarChar, l.client).input('contactPerson', sql.NVarChar, l.contactPerson)
                        .input('telephone', sql.NVarChar, l.telephone).input('email', sql.NVarChar, l.email)
                        .input('physicalAddress', sql.NVarChar, l.physicalAddress).input('salesOwner', sql.NVarChar, l.salesOwner)
                        .input('salesRep', sql.NVarChar, l.salesRep).input('productType', sql.NVarChar, l.productType)
                        .input('prospectValue', sql.Decimal(18,2), parseFloat(l.prospectValue) || null).input('frequency', sql.NVarChar, l.frequency)
                        .input('quoteNo', sql.NVarChar, l.quoteNo).input('dateToPrint', sql.Date, l.dateToPrint || null)
                        .input('outcome', sql.NVarChar, l.outcome || 'New Lead').input('reasonIfUnsuccessful', sql.NVarChar, l.reasonIfUnsuccessful)
                        .input('salesComment', sql.NVarChar, l.salesComment)
                        .input('createdDate', sql.NVarChar, l.createdDate).input('lastModified', sql.NVarChar, l.lastModified)
                        .query(`INSERT INTO Leads (client, contactPerson, telephone, email, physicalAddress, salesOwner, salesRep, productType, prospectValue, frequency, quoteNo, dateToPrint, outcome, reasonIfUnsuccessful, salesComment, createdDate, lastModified)
                                OUTPUT INSERTED.id
                                VALUES (@client, @contactPerson, @telephone, @email, @physicalAddress, @salesOwner, @salesRep, @productType, @prospectValue, @frequency, @quoteNo, @dateToPrint, @outcome, @reasonIfUnsuccessful, @salesComment,
                                        CASE WHEN @createdDate IS NOT NULL THEN TRY_CAST(@createdDate AS DATETIME2) ELSE GETUTCDATE() END,
                                        CASE WHEN @lastModified IS NOT NULL THEN TRY_CAST(@lastModified AS DATETIME2) ELSE NULL END)`);
                    const newLeadId = lr.recordset[0].id;
                    if (l.interactions && l.interactions.length > 0) {
                        for (const ix of l.interactions) {
                            await tx.request()
                                .input('leadId', sql.Int, newLeadId).input('type', sql.NVarChar, ix.type)
                                .input('date', sql.Date, ix.date || null).input('notes', sql.NVarChar, ix.notes)
                                .input('nextFollowUp', sql.Date, ix.nextFollowUp || null).input('timestamp', sql.NVarChar, ix.timestamp)
                                .query(`INSERT INTO Interactions (leadId, type, date, notes, nextFollowUp, timestamp) VALUES (@leadId, @type, @date, @notes, @nextFollowUp, CASE WHEN @timestamp IS NOT NULL THEN TRY_CAST(@timestamp AS DATETIME2) ELSE GETUTCDATE() END)`);
                        }
                    }
                }
            }

            const upsertSetting = `IF EXISTS (SELECT 1 FROM Settings WHERE [key]=@k) UPDATE Settings SET value=@v WHERE [key]=@k ELSE INSERT INTO Settings ([key], value) VALUES (@k, @v)`;
            if (data.productTypes)     await tx.request().input('k',sql.NVarChar,'productTypes').input('v',sql.NVarChar,JSON.stringify(data.productTypes)).query(upsertSetting);
            if (data.outcomes)         await tx.request().input('k',sql.NVarChar,'outcomes').input('v',sql.NVarChar,JSON.stringify(data.outcomes)).query(upsertSetting);
            if (data.lossReasons)      await tx.request().input('k',sql.NVarChar,'lossReasons').input('v',sql.NVarChar,JSON.stringify(data.lossReasons)).query(upsertSetting);
            if (data.frequencyOptions) await tx.request().input('k',sql.NVarChar,'frequencyOptions').input('v',sql.NVarChar,JSON.stringify(data.frequencyOptions)).query(upsertSetting);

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

// =========================================================
// BULK STATUS UPDATE (Admin/Sales Owner only)
// =========================================================

app.patch('/api/leads/bulk-status', requireManager, async (req, res) => {
    try {
        const p = await getPool();
        const { leadIds, newStatus } = req.body;
        if (!leadIds || !leadIds.length || !newStatus) return res.status(400).json({ error: 'leadIds and newStatus required' });
        // Build parameterised IN clause
        const request = p.request().input('status', sql.NVarChar, newStatus);
        const idParams = leadIds.map((id, i) => { request.input(`id${i}`, sql.Int, id); return `@id${i}`; });
        await request.query(`UPDATE Leads SET outcome = @status, lastModified = GETUTCDATE() WHERE id IN (${idParams.join(',')})`);
        res.json({ ok: true, updated: leadIds.length });
    } catch (err) {
        safeError(res, err, 'PATCH /api/leads/bulk-status');
    }
});

// =========================================================
// DASHBOARD KPIs (Admin/Sales Owner only)
// =========================================================

app.get('/api/dashboard/kpis', async (req, res) => {
    if (req.user.role !== 'Admin' && req.user.role !== 'Sales Owner') return res.status(403).json({ error: 'Not authorised' });
    try {
        const p = await getPool();
        const [pipeline, byStage, conversion, activeReps, staleLeads] = await Promise.all([
            p.request().query(`SELECT ISNULL(SUM(prospectValue),0) AS total FROM Leads WHERE outcome NOT IN ('Won','Lost')`),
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
                WHERE outcome NOT IN ('Won','Lost')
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

// =========================================================
// REP PERFORMANCE (Admin/Sales Owner only)
// =========================================================

app.get('/api/reports/rep-performance', async (req, res) => {
    if (req.user.role !== 'Admin' && req.user.role !== 'Sales Owner') return res.status(403).json({ error: 'Not authorised' });
    try {
        const p = await getPool();
        const days = parseInt(req.query.days) || 30;
        const result = await p.request().input('days', sql.Int, days).query(`
            SELECT 
                u.name AS rep,
                COUNT(DISTINCT CASE WHEN l.outcome NOT IN ('Won','Lost') THEN l.id END) AS activeLeads,
                COUNT(DISTINCT CASE WHEN i.timestamp >= DATEADD(DAY,-@days,GETUTCDATE()) THEN i.id END) AS interactions,
                ISNULL(SUM(DISTINCT CASE WHEN l.outcome NOT IN ('Won','Lost') THEN l.prospectValue END),0) AS pipelineValue,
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

// =========================================================
// START
// =========================================================

app.listen(PORT, async () => {
    console.log(`\n  Lead Tracker API running on http://localhost:${PORT}`);
    console.log(`  Auth: NTLM (domain: PAARLMEDIA)\n`);
    try {
        await getPool();
        console.log('  Ready!\n');
    } catch (err) {
        console.error('Could not connect to SQL Server:', err.message);
        console.error('Check DB_CONFIG in server.js\n');
    }
});
