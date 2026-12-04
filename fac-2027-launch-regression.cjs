'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const app=fs.readFileSync('app.js','utf8');
const server=fs.readFileSync('server.js','utf8');
const slots=fs.readFileSync('fac-2027-posti.html','utf8');
const migration=fs.readFileSync('supabase/migrations/20261201082745_fac2027_choreography_capacity.sql','utf8');

assert.match(app,/2027-01-11T08:00:00\.000Z/);
assert.match(app,/posto non ancora riservato/);
assert.match(app,/posto riservato · video/);
assert.match(slots,/Soltanto dopo l’invio della preiscrizione e il caricamento corretto del video entry/);
assert.match(slots,/DUO vale un solo posto/);
assert.match(migration,/\('cerchio', 80\), \('tessuti', 120\)/);
assert.match(migration,/and has_video/);
assert.match(migration,/pg_advisory_xact_lock/);

const phaseSource=server.match(/function registrationPhase\([\s\S]*?\n}\n\nfunction canUploadAthleteFile/)[0]
  .replace(/\n\nfunction canUploadAthleteFile[\s\S]*/, '');
const phaseContext={result:null};
vm.createContext(phaseContext);
vm.runInContext(phaseSource+'\nresult=registrationPhase;',phaseContext);
const registration={enabled:true,preRegistrationOpensAt:'2027-01-11T08:00:00.000Z',preRegistrationClosesAt:'2027-03-08T22:59:59.999Z',registrationClosesAt:'2027-03-21T22:59:59.999Z'};
assert.equal(phaseContext.result(registration,Date.parse('2027-01-11T07:59:59.999Z')),'scheduled');
assert.equal(phaseContext.result(registration,Date.parse('2027-01-11T08:00:00.000Z')),'pre-registration');
assert.equal(phaseContext.result(registration,Date.parse('2027-03-08T22:59:59.999Z')),'pre-registration');
assert.equal(phaseContext.result(registration,Date.parse('2027-03-08T23:00:00.000Z')),'registration');

const dbSource=server.match(/function databaseError\([\s\S]*?\n}\n\nfunction stateFromRow/)[0]
  .replace(/\n\nfunction stateFromRow[\s\S]*/, '');
const dbContext={result:null,accountFailure:(message,statusCode=400,code='account-error')=>Object.assign(new Error(message),{statusCode,payload:{error:code,message}})};
vm.createContext(dbContext);
vm.runInContext(dbSource+'\nresult=databaseError;',dbContext);
const capacity=dbContext.result({message:'scoreflow:fac-capacity'});
assert.equal(capacity.statusCode,409);
assert.equal(capacity.payload.error,'fac-capacity');
assert.match(capacity.message,/posto non è stato riservato/);

console.log('FAC 2027 launch: schedule, capacity, video reservation, DUO notice and conflict messages OK');
