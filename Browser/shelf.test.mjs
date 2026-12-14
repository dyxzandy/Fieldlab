import {test} from 'node:test';
import assert from 'node:assert/strict';
import {matchesTool} from './shelf.js';

test('Search distinguishes abbreviations for the two meters',()=>{
  const tools=['Ammeter','Voltmeter','Rheostat','Resistor'];
  const find=q=>tools.filter(k=>matchesTool(k,k,q));
  assert.deepEqual(find('A meter'),['Ammeter']);
  assert.deepEqual(find(' v-meter '),['Voltmeter']);
  assert.deepEqual(find('Ω'),['Rheostat','Resistor']);
  assert.deepEqual(find('resistance variable'),['Rheostat']);
  assert.deepEqual(find(''),tools)
});
test('Search recognizes common names and body numbers',()=>{
  assert.ok(matchesTool('Gate','Photogate','photo gate'));
  assert.ok(matchesTool('Ramp','Ramp','Incline'));
  assert.ok(matchesTool('Cart','Cart 03','trolley 03'));
  assert.ok(!matchesTool('Cart','Cart 02','trolley 03'))
});
