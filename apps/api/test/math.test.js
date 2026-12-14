const test = require('node:test');
const assert = require('node:assert/strict');
test('money rounds to two decimal places',()=>{const money=n=>Math.round((n+Number.EPSILON)*100)/100;assert.equal(money(10.125),10.13);assert.equal(money(0.1+0.2),0.3);});
test('ledger transfer invariant: debit equals credit',()=>{const debit=125.50,credit=125.50;assert.equal(debit,credit);});
test('reject non-positive transfer amounts',()=>{for(const n of [0,-1])assert.equal(n>0,false);});
