import test from 'node:test';
import assert from 'node:assert/strict';
import { asRequest, misread, origin, parts, readAnswer } from '../../src/translate.js';

test('long lists are split, in order, nothing lost', () => {
  const list = ['a'.repeat(30), 'b'.repeat(80), 'c'.repeat(30), 'd'.repeat(200)];
  const got = parts(list, 100);
  assert.deepEqual(got.flat(), list);
  assert.deepEqual(got.map(p => p.length), [1, 1, 1, 1]);
  assert.equal(parts(['a', 'b', 'c'], 100).length, 1);
});
test('a text already in the language stays word for word; an odd answer is refused', () => {
  assert.deepEqual(readAnswer([['Prepare the offer', 'tr'], ['Call Anar!', 'en'], ['\u200b', 'az']], ['Teklifi hazırla', 'call anar', 'x'], 'en'), ['Prepare the offer', 'call anar', null]);
  assert.throws(() => readAnswer([['a', 'tr']], ['a', 'b'], 'en'));
  assert.throws(() => readAnswer({ error: 1 }, ['a'], 'en'));
});
test('a language nobody in the company writes is a wrong guess', () => {
  assert.equal(misread('Süd al', 'de'), true);
  assert.equal(misread('Kunden anrufen', 'de', ['de']), false);
  assert.equal(misread('Anbar', 'en'), true);
  assert.equal(misread('Call client', 'en'), false);
  assert.equal(misread('Toplantı', 'tr'), false);
});
test('Azerbaijani and Turkish are told apart by their own words', () => {
  for (const t of ['Anbar sayımı', 'Sabah saat 10:00-da iclas', 'Sosial media paylaşımı', 'Kassa hesabatı']) assert.equal(origin(t, 'tr'), 'az', t);
  for (const t of ['Yarın sayım yap', 'Müşteriyi ara', "Saat 10'da toplantı", 'Rapor hazırla']) { assert.equal(origin(t, 'tr'), null, t); assert.equal(origin(t, 'az'), 'tr', t); }
  assert.equal(origin('Süd al', 'fur'), 'az');
  assert.equal(origin('Fatura kes', 'pt'), 'tr');
  assert.equal(origin('Sabah işi', 'tr'), null);   // nothing tells: the guess of the service stays
  assert.equal(origin('Call the client', 'en'), null);
  assert.equal(origin('Подготовить отчёт', 'ru'), null);
});
test('a request stays a request', () => {
  assert.equal(asRequest('Hesabat hazırla', 'Rapor hazırlamak', 'tr'), 'Rapor hazırla');
  assert.equal(asRequest('Fatura kes', 'faktura vermək', 'az'), 'faktura ver');
  assert.equal(asRequest('Hazırlamaq', 'Hazırlamak', 'tr'), 'Hazırlamak');
  assert.equal(asRequest('Çörək', 'Ekmek', 'tr'), 'Ekmek');
  assert.equal(asRequest('Prepare', 'hazırlamak', 'en'), 'hazırlamak');
});
