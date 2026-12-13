'use strict';
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');
const { JSDOM } = require('jsdom');
const refs = require('./scripts/fac-minor-reference');
const order = require('./scripts/start-order');

const fixedDate = new Date('2026-12-13T10:00:00Z');
const minor = { birthDate: '2009-12-13' };
const adult = { birthDate: '2008-12-13' };
const athlete = { firstName: 'QA', lastName: 'Test', discipline: 'Cerchio', categoryId: 'duo', privacyAccepted: true };
const docs = { paymentReceipt: { cloudPath: 'mock' }, photo: {}, medicalCertificate: {}, music: {} };

test('FAC accepts school or coach and uses the Rome birthday boundary', () => {
  assert.equal(refs.issue({ ...minor, schoolName: 'QA scuola' }, fixedDate), '');
  assert.equal(refs.issue({ ...minor, coachName: 'QA coach' }, fixedDate), '');
  assert.equal(refs.issue({ ...minor, schoolName: '   ', coachPhone: '555' }, fixedDate), 'missing');
  assert.equal(refs.issue(adult, fixedDate), '');
  assert.equal(refs.issue({ birthDate: '2026-02-31' }, fixedDate), 'date');
  assert.equal(refs.issue({ birthDate: '2027-01-01' }, fixedDate), 'date');
  assert.equal(refs.ageAt(adult.birthDate, '2026-12-12T22:59:59Z'), 17);
  assert.equal(refs.ageAt(adult.birthDate, '2026-12-12T23:00:00Z'), 18);
});

test('server uses the rule at signup, update and roster approval, including the second athlete', () => {
  const source = readFileSync('server.js', 'utf8');
  assert.equal((source.match(/if \(!validAthleteSubmission\(response, (profile|athlete), fac2027\)\)/g) || []).length, 2);
  assert.match(source, /if \(action === 'approve-roster'\) \{\s*completeness\.missing\.push\(\.\.\.duoPartnerMissing\(profile, partner\)\)/);
  const start = source.indexOf('function duoPartnerMissing(');
  const end = source.indexOf('function registrationPhase(', start);
  const context = { FacReference: { ...refs, issue: profile => refs.issue(profile, fixedDate) }, sendJson: (response, status, body) => Object.assign(response, { status, body }) };
  vm.createContext(context);
  vm.runInContext(source.slice(start, end) + ';this.qa={validAthleteSubmission,registrationCompleteness,duoPartnerMissing};', context);
  const { validAthleteSubmission, registrationCompleteness, duoPartnerMissing } = context.qa;
  const response = {};
  assert.equal(validAthleteSubmission(response, { ...athlete, ...minor, schoolName: 'QA scuola' }, true), true);
  assert.equal(validAthleteSubmission(response, { ...athlete, ...minor, coachName: 'QA coach' }, true), true);
  assert.equal(validAthleteSubmission(response, { ...athlete, ...adult }, true), true);
  assert.equal(validAthleteSubmission(response, { ...athlete, ...minor }, true), false);
  assert.equal(response.body.error, 'minor-reference-required');
  assert.equal(validAthleteSubmission(response, { ...athlete, ...adult }, false), false);
  const lead = { ...adult, duoCode: 'test', attachments: docs, review: { paymentStatus: 'received', videoStatus: 'approved' } };
  assert.equal(registrationCompleteness(lead, true).complete, true);
  const exempt = { ...lead, attachments: { ...docs, medicalCertificate: undefined }, review: { ...lead.review, medicalCertificateExemptAt: fixedDate.toISOString() } };
  assert.equal(registrationCompleteness(exempt, true).complete, true);
  assert.equal(registrationCompleteness(exempt, false).complete, false);
  assert.equal(registrationCompleteness({ ...lead, ...minor }, true).complete, false);
  assert.deepEqual([...duoPartnerMissing(lead, { ...minor, attachments: docs })], ['scuola o coach di riferimento del secondo atleta']);
  assert.deepEqual([...duoPartnerMissing(lead, { ...minor, coachName: 'QA coach', attachments: docs })], []);
  assert.deepEqual([...duoPartnerMissing(lead, { ...adult, attachments: docs })], []);
});

test('FAC form allows either reference and marks an empty pair invalid only for a minor', () => {
  const { window } = new JSDOM('<form></form>');
  const source = readFileSync('app.js', 'utf8');
  const opening = source.indexOf('  function athleteProfileFields(');
  const body = source.slice(opening, source.indexOf('  function profileFromForm(', opening));
  const binding = source.indexOf('  function bindFacMinorReference(');
  const bind = source.slice(binding, source.indexOf('\n  function ', binding + 3));
  const context = { escapeHtml: String, uiLanguage: () => 'it', ScoreFlowFacReference: { ...refs, issue: profile => refs.issue(profile, fixedDate) } };
  vm.createContext(context);
  vm.runInContext(body + bind + ';this.qa={athleteProfileFields,bindFacMinorReference};', context);
  const form = window.document.querySelector('form');
  form.innerHTML = context.qa.athleteProfileFields({ fac2027: true }, minor, true);
  context.qa.bindFacMinorReference(form, { fac2027: true });
  const { birthDate, schoolName, coachName, coachPhone } = form.elements;
  assert.equal(schoolName.required || coachName.required || coachPhone.required, false);
  assert.equal(schoolName.validity.customError, true);
  coachName.value = 'QA coach'; coachName.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.equal(schoolName.validity.customError, false);
  coachName.value = ''; schoolName.value = 'QA scuola'; schoolName.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.equal(schoolName.validity.customError, false);
  schoolName.value = ''; birthDate.value = adult.birthDate; birthDate.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.equal(schoolName.validity.customError, false);
  window.close();
});

function fixture() {
  const e = { disciplines: ['Cerchio', 'Tessuti'], categories: [
    { id: 'junior', name: 'Junior', discipline: 'Cerchio', levels: ['Base', 'Intermedio'] },
    { id: 'elite', name: 'Elite', discipline: 'Cerchio' },
    { id: 'teen', name: 'Teen - Avanzato', discipline: 'Tessuti' }],
    participants: [
      { id: 'base1', categoryId: 'junior', discipline: 'Cerchio', level: 'base' },
      { id: 'tessuti1', categoryId: 'teen', discipline: 'Tessuti', level: 'Avanzato' },
      { id: 'elite1', categoryId: 'elite', discipline: 'Cerchio' },
      { id: 'base2', categoryId: 'junior', discipline: 'Cerchio', level: ' Base ' }],
    scores: [], control: { status: 'setup', currentParticipantId: 'base1' } };
  return e;
}

test('schedule preserves separate disciplines, handles empty blocks and keeps order within each block', () => {
  const e = fixture();
  const [cerchio, tessuti] = order.groups(e);
  assert.deepEqual(cerchio.blocks.map(b => [b.name, b.level, b.participants.length]), [['Junior', 'Base', 2], ['Junior', 'Intermedio', 0], ['Elite', '', 1]]);
  assert.equal(tessuti.blocks.length, 1);
  assert.equal(order.arrange(e, tessuti.blocks[0].key, -1), false);
  assert.equal(order.arrange(e, cerchio.blocks[1].key, -1), true);
  assert.equal(order.arrange(e, cerchio.blocks[2].key, -1), true);
  assert.deepEqual(e.participants.map(p => p.id), ['elite1', 'base1', 'base2', 'tessuti1']);
  assert.equal(e.control.currentParticipantId, 'elite1');
  const restored = JSON.parse(JSON.stringify(e));
  restored.participants.push({ id: 'junior-new', categoryId: 'junior', discipline: 'Cerchio', level: 'Intermedio' });
  assert.equal(order.apply(restored), true);
  assert.deepEqual(restored.participants.map(p => p.id), ['junior-new', 'elite1', 'base1', 'base2', 'tessuti1']);
  assert.deepEqual(restored.participants.map(p => p.order), [1, 2, 3, 4, 5]);
});

test('new block controls will not rearrange a live event or one with recorded scores', () => {
  for (const change of [e => { e.control.status = 'competing'; }, e => { e.scores.push({ id: 'sim' }); }, e => { e.publicVotes = [{ id: 'sim' }]; }]) {
    const e = fixture();
    order.arrange(e);
    change(e);
    const before = JSON.stringify(e);
    assert.equal(order.arrange(e, order.groups(e)[0].blocks[1].key, -1), false);
    assert.equal(order.apply(e), false);
    assert.equal(JSON.stringify(e), before);
  }
});

test('archive hides confirmed entries and their partners from the active list without deleting records', () => {
  const partner = { profile: { duoRole: 'partner', duoCode: 'duo-1' } };
  assert.equal(order.archivedRegistration(partner, false, new Set()), false);
  assert.equal(order.archivedRegistration(partner, false, new Set(['duo-1'])), true);
  assert.equal(order.archivedRegistration({ profile: {} }, true, new Set()), true);
  assert.equal(order.archivedRegistration({ profile: { review: { status: 'roster-approved' } } }, false, new Set()), false);
  assert.equal(order.archivedRegistration({ profile: { review: { status: 'withdrawn' } } }, false, new Set()), true);
  assert.equal(order.archivedRegistration({ profile: { review: { status: 'duplicate' } } }, false, new Set()), true);
});

test('an organizer can record the FAC fee before video approval and without a receipt', async () => {
  const source = readFileSync('server.js', 'utf8');
  const start = source.indexOf("  if (adminRoute && adminRoute.action === 'registrations' && request.method === 'POST')");
  const end = source.indexOf("  if (adminRoute && adminRoute.action === 'license/activate'", start);
  const originalReview = { status: 'submitted', videoStatus: 'pending', paymentStatus: 'pending', reason: 'Existing review note' };
  const row = { id: 'group', event_id: 'event', updated_at: 'original', profile_json: {
    athletes: [
      { id: 'selected', categoryId: 'original-category', attachments: {}, review: originalReview },
      { id: 'sibling', review: { paymentStatus: 'pending' } }
    ]
  } };
  let saved;
  let response;
  let requestedAction = 'mark-paid';
  let matchesRevision = true;
  const client = { from: () => ({
    select() { return this; },
    eq(key, value) { if (key === 'updated_at') assert.equal(value, row.updated_at); return this; },
    update(value) { saved = value; return this; },
    async maybeSingle() { return { data: saved ? (matchesRevision ? { id: row.id } : null) : row }; }
  }) };
  const context = {
    adminRoute: { action: 'registrations', tenantKey: 'fac' }, request: { method: 'POST' }, response: {},
    registrationTable: 'registrations', authenticatedTenant: async () => ({ supabase: client }),
    readJsonBody: async () => ({ registrationId: row.id, athleteId: 'selected', action: requestedAction, categoryId: 'ignore-caller-category' }),
    cleanAccountProfile: structuredClone,
    findAccountAthlete: (group, id) => group.athletes.find(item => item.id === id),
    readTenant: async () => ({ state_json: { events: [{ id: row.event_id }] } }), stateFromRow: value => value,
    isFac2027: () => true,
    replaceAccountAthlete: (group, athlete) => ({ athletes: group.athletes.map(item => item.id === athlete.id ? athlete : item) }),
    registrationCompleteness: profile => ({ complete: profile.review.videoStatus === 'approved' }),
    sendJson: (_response, status, body) => { response = { status, body }; },
    accountFailure: (message, status, code) => Object.assign(new Error(message), { status, code })
  };
  const handler = vm.runInNewContext(`(async () => { ${source.slice(start, end)} })`, context);
  await handler();
  assert.equal(response.status, 200);
  assert.equal(response.body.registration.completeness.complete, false);
  const [selected, sibling] = saved.profile_json.athletes;
  assert.equal(selected.categoryId, 'original-category');
  assert.equal(selected.review.videoStatus, 'pending');
  assert.equal(selected.review.reason, 'Existing review note');
  assert.equal(selected.review.paymentStatus, 'received');
  assert.equal(selected.review.paymentAmountCents, 6000);
  assert.ok(Number.isFinite(Date.parse(selected.review.paymentRecordedAt)));
  assert.equal(sibling.review.paymentStatus, 'pending');
  row.profile_json = saved.profile_json;
  saved = null;
  await handler();
  assert.equal(saved.profile_json.athletes[0].review.paymentRecordedAt, selected.review.paymentRecordedAt);
  saved = null;
  matchesRevision = false;
  await assert.rejects(handler(), { status: 409, code: 'registration-changed' });
  saved = null;
  matchesRevision = true;
  requestedAction = 'mark-unpaid';
  await handler();
  assert.equal(saved.profile_json.athletes[0].review.paymentStatus, 'pending');
  assert.equal(saved.profile_json.athletes[0].review.paymentAmountCents, null);
});
