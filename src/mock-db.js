'use strict';

const nextId = { leads: 100, interactions: 200, clients: 20, users: 10 };

const seedLeads = [
  { id: 1, client: 'Acme Packaging', contactPerson: 'Thabo Nkosi', telephone: '011-234-5678', email: 'thabo@acmepack.co.za', physicalAddress: '14 Industrial Rd, Johannesburg', salesOwner: 'Sarah Johnson', salesRep: 'Mike Davis', productType: 'Flexible Packaging', prospectValue: 125000, frequency: 'Monthly', quoteNo: 'Q2026-042', dateToPrint: '2026-06-15', outcome: 'Proposal Sent', reasonIfUnsuccessful: null, salesComment: 'Very interested, awaiting board approval', createdDate: '2026-03-01T08:00:00', lastModified: '2026-04-15T10:30:00' },
  { id: 2, client: 'Cape Print Co', contactPerson: 'Annika Botha', telephone: '021-987-6543', email: 'annika@capeprint.co.za', physicalAddress: '7 Harbour St, Cape Town', salesOwner: 'Sarah Johnson', salesRep: 'Lisa Van Der Berg', productType: 'Brochures', prospectValue: 45000, frequency: 'Quarterly', quoteNo: 'Q2026-031', dateToPrint: null, outcome: 'Contacted', reasonIfUnsuccessful: null, salesComment: 'Sent samples, awaiting feedback', createdDate: '2026-03-15T09:00:00', lastModified: '2026-04-10T14:00:00' },
  { id: 3, client: 'JHB Labels Direct', contactPerson: 'Sipho Dlamini', telephone: '011-567-8901', email: 'sipho@jhblabels.co.za', physicalAddress: '22 Braamfontein Ave, Johannesburg', salesOwner: 'Sarah Johnson', salesRep: 'Mike Davis', productType: 'Labels', prospectValue: 78500, frequency: 'Monthly', quoteNo: 'Q2026-055', dateToPrint: '2026-05-30', outcome: 'Negotiating', reasonIfUnsuccessful: null, salesComment: 'Price negotiation ongoing', createdDate: '2026-02-20T10:00:00', lastModified: '2026-05-01T09:00:00' },
  { id: 4, client: 'Durban Distributors', contactPerson: 'Priya Naidoo', telephone: '031-456-7890', email: 'priya@durbandist.co.za', physicalAddress: '5 Marine Parade, Durban', salesOwner: 'Sarah Johnson', salesRep: 'James Mokoena', productType: 'Corrugated', prospectValue: 210000, frequency: 'Once-off', quoteNo: 'Q2026-018', dateToPrint: null, outcome: 'New Lead', reasonIfUnsuccessful: null, salesComment: '', createdDate: '2026-05-05T11:00:00', lastModified: null },
  { id: 5, client: 'Pretoria Publishers', contactPerson: 'Gerrit van Tonder', telephone: '012-345-6789', email: 'gerrit@ptapublish.co.za', physicalAddress: '3 Church St, Pretoria', salesOwner: 'Sarah Johnson', salesRep: 'Lisa Van Der Berg', productType: 'Brochures', prospectValue: 32000, frequency: 'Annual', quoteNo: 'Q2026-009', dateToPrint: '2026-04-01', outcome: 'Won', reasonIfUnsuccessful: null, salesComment: 'Signed and delivered', createdDate: '2026-01-10T08:00:00', lastModified: '2026-04-02T16:00:00' },
  { id: 6, client: 'Soweto Supermarkets', contactPerson: 'Nomsa Zulu', telephone: '011-890-1234', email: 'nomsa@sowetosuper.co.za', physicalAddress: '88 Vilakazi St, Soweto', salesOwner: 'Sarah Johnson', salesRep: 'Mike Davis', productType: 'Labels', prospectValue: 95000, frequency: 'Monthly', quoteNo: 'Q2026-027', dateToPrint: null, outcome: 'Lost', reasonIfUnsuccessful: 'Price', salesComment: 'Went with competitor, lower price', createdDate: '2026-02-01T09:00:00', lastModified: '2026-03-20T11:00:00' },
  { id: 7, client: 'Eastern Cape Foods', contactPerson: 'Luyanda Mthembu', telephone: '041-234-5678', email: 'luyanda@ecfoods.co.za', physicalAddress: '10 Cape Rd, Port Elizabeth', salesOwner: 'Sarah Johnson', salesRep: 'James Mokoena', productType: 'Flexible Packaging', prospectValue: 180000, frequency: 'Monthly', quoteNo: 'Q2026-048', dateToPrint: '2026-07-01', outcome: 'Proposal Sent', reasonIfUnsuccessful: null, salesComment: 'Large account, high priority', createdDate: '2026-04-01T09:00:00', lastModified: '2026-04-28T13:00:00' },
  { id: 8, client: 'Sun Coast Media', contactPerson: 'Rachel Govender', telephone: '031-678-9012', email: 'rachel@suncoast.co.za', physicalAddress: '1 Sun Blvd, Umhlanga', salesOwner: 'Sarah Johnson', salesRep: 'Lisa Van Der Berg', productType: 'Brochures', prospectValue: 28000, frequency: 'Quarterly', quoteNo: 'Q2026-061', dateToPrint: null, outcome: 'Contacted', reasonIfUnsuccessful: null, salesComment: '', createdDate: '2026-05-01T10:00:00', lastModified: '2026-05-08T10:00:00' }
];

const seedInteractions = [
  { id: 1, leadId: 1, type: 'Call', date: '2026-03-10', notes: 'Initial discovery call. Client confirmed interest in flexible packaging.', nextFollowUp: '2026-03-24', timestamp: '2026-03-10T09:00:00' },
  { id: 2, leadId: 1, type: 'Email', date: '2026-03-24', notes: 'Sent product catalogue and pricing sheet. Client responded positively.', nextFollowUp: '2026-04-07', timestamp: '2026-03-24T14:00:00' },
  { id: 3, leadId: 1, type: 'Meeting', date: '2026-04-07', notes: 'Face-to-face meeting at client site. Presented proposal Q2026-042. Awaiting board approval.', nextFollowUp: '2026-04-21', timestamp: '2026-04-07T10:00:00' },
  { id: 4, leadId: 2, type: 'Email', date: '2026-03-16', notes: 'Introductory email sent with samples.', nextFollowUp: '2026-03-30', timestamp: '2026-03-16T11:00:00' },
  { id: 5, leadId: 2, type: 'Call', date: '2026-04-02', notes: 'Follow-up call. Client received samples, reviewing with design team.', nextFollowUp: '2026-04-16', timestamp: '2026-04-02T15:00:00' },
  { id: 6, leadId: 3, type: 'Call', date: '2026-02-25', notes: 'Cold call. Client interested in label printing, requested quote.', nextFollowUp: '2026-03-10', timestamp: '2026-02-25T10:00:00' },
  { id: 7, leadId: 3, type: 'Meeting', date: '2026-03-15', notes: 'Presented quote Q2026-055. Client wants 15% discount.', nextFollowUp: '2026-04-01', timestamp: '2026-03-15T09:00:00' },
  { id: 8, leadId: 3, type: 'Call', date: '2026-05-01', notes: 'Negotiation call. Agreed to 8% discount. Awaiting sign-off.', nextFollowUp: '2026-05-15', timestamp: '2026-05-01T09:00:00' },
  { id: 9, leadId: 5, type: 'Call', date: '2026-01-15', notes: 'Initial call, client interested in annual brochure print run.', nextFollowUp: '2026-01-29', timestamp: '2026-01-15T10:00:00' },
  { id: 10, leadId: 5, type: 'Meeting', date: '2026-02-05', notes: 'Site visit and briefing. Quote submitted Q2026-009.', nextFollowUp: '2026-02-20', timestamp: '2026-02-05T14:00:00' },
  { id: 11, leadId: 5, type: 'Email', date: '2026-03-28', notes: 'Client accepted quote. PO received.', nextFollowUp: null, timestamp: '2026-03-28T09:00:00' },
  { id: 12, leadId: 6, type: 'Call', date: '2026-02-05', notes: 'Introductory call. Large labels requirement discussed.', nextFollowUp: '2026-02-20', timestamp: '2026-02-05T11:00:00' },
  { id: 13, leadId: 6, type: 'Meeting', date: '2026-02-25', notes: 'Presented proposal. Client comparing with two other suppliers.', nextFollowUp: '2026-03-10', timestamp: '2026-02-25T14:00:00' },
  { id: 14, leadId: 6, type: 'Call', date: '2026-03-18', notes: 'Client went with competitor - lower price. Deal lost.', nextFollowUp: null, timestamp: '2026-03-18T10:00:00' },
  { id: 15, leadId: 7, type: 'Email', date: '2026-04-05', notes: 'Sent intro pack and capabilities brochure.', nextFollowUp: '2026-04-15', timestamp: '2026-04-05T09:00:00' },
  { id: 16, leadId: 7, type: 'Call', date: '2026-04-16', notes: 'Client very interested. Packaging for new product launch. Requested urgent quote.', nextFollowUp: '2026-04-24', timestamp: '2026-04-16T10:00:00' },
  { id: 17, leadId: 7, type: 'Meeting', date: '2026-04-28', notes: 'Proposal Q2026-048 presented. High priority account - following up weekly.', nextFollowUp: '2026-05-12', timestamp: '2026-04-28T13:00:00' },
  { id: 18, leadId: 8, type: 'Call', date: '2026-05-06', notes: 'First contact. Media company looking for quarterly brochure printing.', nextFollowUp: '2026-05-13', timestamp: '2026-05-06T10:00:00' }
];

const seedClients = [
  { id: 1, name: 'Acme Packaging', address: '14 Industrial Rd, Johannesburg', telephone: '011-234-5678', email: 'accounts@acmepack.co.za', contactPerson: 'Thabo Nkosi' },
  { id: 2, name: 'Cape Print Co', address: '7 Harbour St, Cape Town', telephone: '021-987-6543', email: 'info@capeprint.co.za', contactPerson: 'Annika Botha' },
  { id: 3, name: 'Standard Labels SA', address: '55 Randburg Rd, Johannesburg', telephone: '011-777-8888', email: 'orders@standardlabels.co.za', contactPerson: 'Karen Smith' },
  { id: 4, name: 'Durban Packaging Ltd', address: '5 Marine Parade, Durban', telephone: '031-456-7890', email: 'procurement@durbpack.co.za', contactPerson: 'Priya Naidoo' },
  { id: 5, name: 'Sun Media Group', address: '1 Sun Blvd, Umhlanga', telephone: '031-678-9012', email: 'media@suncoast.co.za', contactPerson: 'Rachel Govender' }
];

const seedUsers = [
  { id: 1, name: 'Admin Demo', email: 'admin@novusprint.co.za', role: 'Admin', adUsername: 'mockadmin', createdAt: '2025-01-01T00:00:00' },
  { id: 2, name: 'Sarah Johnson', email: 'sarah@novusprint.co.za', role: 'Sales Owner', adUsername: 'sjohnson', createdAt: '2025-01-01T00:00:00' },
  { id: 3, name: 'Mike Davis', email: 'mike@novusprint.co.za', role: 'Rep', adUsername: 'mdavis', createdAt: '2025-01-01T00:00:00' },
  { id: 4, name: 'Lisa Van Der Berg', email: 'lisa@novusprint.co.za', role: 'AE', adUsername: 'lvdb', createdAt: '2025-01-01T00:00:00' },
  { id: 5, name: 'James Mokoena', email: 'james@novusprint.co.za', role: 'Rep', adUsername: 'jmokoena', createdAt: '2025-01-01T00:00:00' }
];

let leads = seedLeads.map(l => ({ ...l }));
let interactions = seedInteractions.map(i => ({ ...i }));
let clients = seedClients.map(c => ({ ...c }));
let users = seedUsers.map(u => ({ ...u }));
let settings = {
  productTypes: ['Flexible Packaging', 'Brochures', 'Labels', 'Corrugated', 'Rigid Boxes', 'Point of Sale'],
  outcomes: ['New Lead', 'Contacted', 'Proposal Sent', 'Negotiating', 'Won', 'Lost', 'Delivered', 'Cancelled'],
  lossReasons: ['Price', 'Competitor', 'No Budget', 'Timing', 'Quality Concerns'],
  frequencyOptions: ['Once-off', 'Monthly', 'Quarterly', 'Bi-annual', 'Annual']
};

function handleQuery(sql, inputs) {
  const q = sql.replace(/\s+/g, ' ').trim().toLowerCase();

  if (q.includes('select 1')) return { recordset: [{ ok: 1 }] };

  // Leads + interactions join
  if (q.includes('from leads') && q.includes('left join interactions')) {
    const filtered = inputs.userName
      ? leads.filter(l => l.salesRep === inputs.userName)
      : [...leads];
    filtered.sort((a, b) => new Date(b.createdDate) - new Date(a.createdDate));
    const rows = [];
    for (const lead of filtered) {
      const ixs = interactions.filter(i => i.leadId === lead.id)
        .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
      if (ixs.length === 0) {
        rows.push({ ...lead, ixId: null, ixType: null, ixDate: null, ixNotes: null, ixNextFollowUp: null, ixTimestamp: null });
      } else {
        for (const ix of ixs) {
          rows.push({ ...lead, ixId: ix.id, ixType: ix.type, ixDate: ix.date, ixNotes: ix.notes, ixNextFollowUp: ix.nextFollowUp, ixTimestamp: ix.timestamp });
        }
      }
    }
    return { recordset: rows };
  }

  // Select lead by id
  if (q.startsWith('select * from leads where id')) {
    const id = inputs.id2 !== undefined ? inputs.id2 : inputs.id;
    return { recordset: leads.filter(l => l.id === id) };
  }

  // Insert lead
  if (q.startsWith('insert into leads')) {
    const newLead = {
      id: ++nextId.leads, client: inputs.client, contactPerson: inputs.contactPerson,
      telephone: inputs.telephone, email: inputs.email, physicalAddress: inputs.physicalAddress,
      salesOwner: inputs.salesOwner, salesRep: inputs.salesRep, productType: inputs.productType,
      prospectValue: inputs.prospectValue, frequency: inputs.frequency, quoteNo: inputs.quoteNo,
      dateToPrint: inputs.dateToPrint || null, outcome: inputs.outcome || 'New Lead',
      reasonIfUnsuccessful: inputs.reasonIfUnsuccessful || null, salesComment: inputs.salesComment || null,
      createdDate: inputs.createdDate || new Date().toISOString(),
      lastModified: inputs.lastModified || null
    };
    leads.push(newLead);
    return { recordset: [newLead] };
  }

  // Bulk status update
  if (q.includes('update leads set outcome')) {
    const idKeys = Object.keys(inputs).filter(k => k.startsWith('id'));
    const ids = new Set(idKeys.map(k => inputs[k]));
    for (const lead of leads) {
      if (ids.has(lead.id)) { lead.outcome = inputs.status; lead.lastModified = new Date().toISOString(); }
    }
    return { recordset: [] };
  }

  // Update lead lastModified only
  if (q.includes('update leads set lastmodified')) {
    const id = inputs.id !== undefined ? inputs.id : inputs.lid;
    const lead = leads.find(l => l.id === id);
    if (lead) lead.lastModified = new Date().toISOString();
    return { recordset: [] };
  }

  // Update lead fields
  if (q.startsWith('update leads set')) {
    const id = inputs.id;
    const lead = leads.find(l => l.id === id);
    if (lead) {
      const allowed = ['client', 'contactPerson', 'telephone', 'email', 'physicalAddress', 'salesOwner', 'salesRep', 'productType', 'prospectValue', 'frequency', 'quoteNo', 'dateToPrint', 'outcome', 'reasonIfUnsuccessful', 'salesComment'];
      for (const key of allowed) {
        if (inputs[key] !== undefined) lead[key] = inputs[key];
      }
      lead.lastModified = new Date().toISOString();
    }
    return { recordset: [] };
  }

  // Delete interactions for lead
  if (q.startsWith('delete from interactions where leadid')) {
    const id = inputs.id !== undefined ? inputs.id : inputs.id2;
    interactions = interactions.filter(i => i.leadId !== id);
    return { recordset: [] };
  }

  // Delete lead
  if (q.startsWith('delete from leads where id')) {
    const id = inputs.id !== undefined ? inputs.id : inputs.id2;
    leads = leads.filter(l => l.id !== id);
    return { recordset: [] };
  }

  // Bulk delete (restore)
  if (q === 'delete from interactions') { interactions = []; return { recordset: [] }; }
  if (q === 'delete from leads') { leads = []; return { recordset: [] }; }
  if (q === 'delete from clients') { clients = []; return { recordset: [] }; }

  // Select interaction leadId
  if (q.startsWith('select leadid from interactions where id')) {
    const id = inputs.id !== undefined ? inputs.id : inputs.id2;
    const ix = interactions.find(i => i.id === id);
    return { recordset: ix ? [{ leadId: ix.leadId }] : [] };
  }

  // Select interaction by id
  if (q.startsWith('select * from interactions where id')) {
    const id = inputs.id2 !== undefined ? inputs.id2 : inputs.id;
    return { recordset: interactions.filter(i => i.id === id) };
  }

  // Insert interaction
  if (q.startsWith('insert into interactions')) {
    const newIx = {
      id: ++nextId.interactions, leadId: inputs.leadId, type: inputs.type,
      date: inputs.date || null, notes: inputs.notes || null, nextFollowUp: inputs.nextFollowUp || null,
      timestamp: inputs.timestamp || new Date().toISOString()
    };
    interactions.push(newIx);
    return { recordset: [newIx] };
  }

  // Update interaction
  if (q.startsWith('update interactions set')) {
    const id = inputs.id;
    const ix = interactions.find(i => i.id === id);
    if (ix) { ix.type = inputs.type; ix.date = inputs.date; ix.notes = inputs.notes; ix.nextFollowUp = inputs.nextFollowUp; }
    return { recordset: [] };
  }

  // Delete interaction
  if (q.startsWith('delete from interactions where id')) {
    const id = inputs.id !== undefined ? inputs.id : inputs.id2;
    interactions = interactions.filter(i => i.id !== id);
    return { recordset: [] };
  }

  // Clients list
  if (q.startsWith('select * from clients order')) {
    return { recordset: [...clients].sort((a, b) => a.name.localeCompare(b.name)) };
  }

  // Client by id
  if (q.startsWith('select * from clients where id')) {
    const id = inputs.id2 !== undefined ? inputs.id2 : inputs.id;
    return { recordset: clients.filter(c => c.id === id) };
  }

  // Insert client
  if (q.startsWith('insert into clients')) {
    const c = { id: ++nextId.clients, name: inputs.name, address: inputs.address, telephone: inputs.telephone, email: inputs.email, contactPerson: inputs.contactPerson };
    clients.push(c);
    return { recordset: [c] };
  }

  // Update client
  if (q.startsWith('update clients set')) {
    const c = clients.find(c => c.id === inputs.id);
    if (c) { c.name = inputs.name; c.address = inputs.address; c.telephone = inputs.telephone; c.email = inputs.email; c.contactPerson = inputs.contactPerson; }
    return { recordset: [] };
  }

  // Delete client
  if (q.startsWith('delete from clients where id')) {
    const id = inputs.id !== undefined ? inputs.id : inputs.id2;
    clients = clients.filter(c => c.id !== id);
    return { recordset: [] };
  }

  // Users list
  if (q.includes('from users') && q.includes('order by name')) {
    return { recordset: [...users].sort((a, b) => a.name.localeCompare(b.name)) };
  }

  // User by id
  if (q.includes('from users') && q.includes('where id')) {
    const id = inputs.id2 !== undefined ? inputs.id2 : inputs.id;
    return { recordset: users.filter(u => u.id === id) };
  }

  // Insert user
  if (q.startsWith('insert into users')) {
    const u = { id: ++nextId.users, name: inputs.name, email: inputs.email, role: inputs.role, adUsername: inputs.adUsername || null, createdAt: new Date().toISOString() };
    users.push(u);
    return { recordset: [u] };
  }

  // Update user
  if (q.startsWith('update users set')) {
    const u = users.find(u => u.id === inputs.id);
    if (u) { u.name = inputs.name; u.email = inputs.email; u.role = inputs.role; u.adUsername = inputs.adUsername || null; }
    return { recordset: [] };
  }

  // Delete user
  if (q.startsWith('delete from users')) {
    users = users.filter(u => u.id !== inputs.id);
    return { recordset: [] };
  }

  // Settings read
  if (q.startsWith('select [key], value from settings')) {
    return { recordset: Object.entries(settings).map(([key, value]) => ({ key, value: JSON.stringify(value) })) };
  }

  // Settings upsert (key/value or k/v inputs)
  if (q.includes('settings') && (q.includes('update') || q.includes('insert'))) {
    const key = inputs.key !== undefined ? inputs.key : inputs.k;
    const raw = inputs.value !== undefined ? inputs.value : inputs.v;
    if (key) { try { settings[key] = JSON.parse(raw); } catch { settings[key] = raw; } }
    return { recordset: [] };
  }

  // Dashboard: pipeline total
  if (q.includes('sum(prospectvalue)') && q.includes('outcome not in')) {
    const val = leads.filter(l => !['Won', 'Lost', 'Delivered', 'Cancelled'].includes(l.outcome))
      .reduce((s, l) => s + (l.prospectValue || 0), 0);
    return { recordset: [{ total: val }] };
  }

  // Dashboard: by stage
  if (q.includes('group by outcome')) {
    const groups = {};
    for (const l of leads) {
      groups[l.outcome] = groups[l.outcome] || { outcome: l.outcome, cnt: 0, val: 0 };
      groups[l.outcome].cnt++;
      groups[l.outcome].val += l.prospectValue || 0;
    }
    return { recordset: Object.values(groups) };
  }

  // Dashboard: won/closed MTD
  if (q.includes('wonmtd') && q.includes('closedmtd')) {
    const start = new Date(); start.setDate(1); start.setHours(0, 0, 0, 0);
    const wonMTD = leads.filter(l => l.outcome === 'Won' && l.lastModified && new Date(l.lastModified) >= start).length;
    const closedMTD = leads.filter(l => ['Won', 'Lost'].includes(l.outcome) && l.lastModified && new Date(l.lastModified) >= start).length;
    return { recordset: [{ wonMTD, closedMTD }] };
  }

  // Dashboard: active reps
  if (q.includes('top 5') && q.includes('ixcount')) {
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const counts = {};
    for (const ix of interactions) {
      if (new Date(ix.timestamp) >= cutoff) {
        const lead = leads.find(l => l.id === ix.leadId);
        if (lead) counts[lead.salesRep] = (counts[lead.salesRep] || 0) + 1;
      }
    }
    return { recordset: Object.entries(counts).map(([salesRep, ixCount]) => ({ salesRep, ixCount })).sort((a, b) => b.ixCount - a.ixCount).slice(0, 5) };
  }

  // Dashboard: stale leads
  if (q.includes('not exists') && q.includes('dateadd')) {
    const cutoff = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
    const stale = leads.filter(l => !['Won', 'Lost', 'Delivered', 'Cancelled'].includes(l.outcome) &&
      !interactions.some(ix => ix.leadId === l.id && new Date(ix.timestamp) >= cutoff));
    return { recordset: [{ cnt: stale.length }] };
  }

  // Reports: rep performance
  if (q.includes('activeleads') || (q.includes('from users') && q.includes('left join leads'))) {
    const days = inputs.days || 30;
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
    const reps = users.filter(u => ['Rep', 'AE'].includes(u.role));
    return {
      recordset: reps.map(u => {
        const repLeads = leads.filter(l => l.salesRep === u.name);
        const active = repLeads.filter(l => !['Won', 'Lost', 'Delivered', 'Cancelled'].includes(l.outcome));
        const repIxs = interactions.filter(ix => repLeads.some(l => l.id === ix.leadId) && new Date(ix.timestamp) >= cutoff);
        return {
          rep: u.name, activeLeads: active.length,
          interactions: repIxs.length,
          pipelineValue: active.reduce((s, l) => s + (l.prospectValue || 0), 0),
          wonMTD: repLeads.filter(l => l.outcome === 'Won' && l.lastModified && new Date(l.lastModified) >= monthStart).length,
          closedMTD: repLeads.filter(l => ['Won', 'Lost'].includes(l.outcome) && l.lastModified && new Date(l.lastModified) >= monthStart).length
        };
      }).sort((a, b) => b.interactions - a.interactions)
    };
  }

  console.warn('[mock-db] unhandled query:', sql.substring(0, 80).replace(/\s+/g, ' '));
  return { recordset: [] };
}

function createMockRequest() {
  const inputs = {};
  const req = {
    input(name, _type, value) { inputs[name] = value; return req; },
    async query(sql) { return handleQuery(sql, inputs); }
  };
  return req;
}

class MockTransaction {
  constructor(_pool) {}
  async begin() {}
  request() { return createMockRequest(); }
  async commit() {}
  async rollback() {}
}

function createMockPool() {
  return {
    connected: true,
    request: createMockRequest
  };
}

function createMockSqlModule(pool) {
  return {
    NVarChar: 'NVarChar', Int: 'Int', Decimal: () => 'Decimal', Date: 'Date',
    Transaction: MockTransaction,
    connect: async () => pool
  };
}

const mockUsers = users;

module.exports = { createMockPool, createMockSqlModule, mockUsers };
