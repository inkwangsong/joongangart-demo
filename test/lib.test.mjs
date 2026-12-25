import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseLyricsTxt, toLyricsTxt, titleKey, lyricsFileBytes, longSlides } from '../lib/lyrics.mjs';
import { csvCell, csvText } from '../lib/csv.mjs';
import { nameKey, isEmail, isBirth6, contactState, newPayeeNames } from '../lib/payee.mjs';
import { computeRoyalty } from '../lib/royalty.mjs';
import { zipBytes, crc32 } from '../lib/zip.mjs';

test('가사: 곡집 한 파일을 크레딧 줄로 곡마다 나눈다', () => {
  const txt = '﻿첫째 곡\r\nArr. by 진선미\r\n\r\n가 나\r\n다 라\r\n\r\n마 바\r\n\r\n둘째 곡 (부활절)\r\nMusic by A, Words by B\r\n\r\n사 아\r\n';
  const songs = parseLyricsTxt(txt);
  assert.equal(songs.length, 2);
  assert.deepEqual(songs[0], { title: '첫째 곡', credit: 'Arr. by 진선미', sub: '', slides: [['가 나', '다 라'], ['마 바']] });
  assert.equal(songs[1].slides.length, 1);
});
test('가사: TXT로 만들면 CRLF · 빈 줄 = 슬라이드 · 끝에 줄바꿈, 다시 읽으면 같다', () => {
  const songs = [{ title: '곡', credit: 'Arr. by X', slides: [['a', 'b'], ['c']] }, { title: '가사 없는 곡', credit: '', slides: [] }];
  const txt = toLyricsTxt(songs);
  assert.equal(txt, '곡\r\nArr. by X\r\n\r\na\r\nb\r\n\r\nc\r\n');
  assert.deepEqual(parseLyricsTxt(txt)[0].slides, songs[0].slides);
  assert.deepEqual([...lyricsFileBytes(songs).slice(0, 3)], [0xEF, 0xBB, 0xBF]);
});
test('가사: 곡명 열쇠는 괄호 · 문장부호 · 띄어쓰기를 무시', () => {
  assert.equal(titleKey('살아나신 주! (부활절)'), titleKey('살아나신주'));
  assert.equal(longSlides({ slides: [['1', '2', '3', '4'], ['1']] }), 1);
});
test('CSV: 수식으로 시작하는 글자는 막고 숫자는 그대로', () => {
  assert.equal(csvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
  assert.equal(csvCell('@SUM(A1)'), '"\'@SUM(A1)"');
  assert.equal(csvCell('-1000'), '"-1000"');
  assert.equal(csvCell(47830), '"47830"');
  assert.equal(csvText([['이름', '금액'], ['진선미', 47830]]), '"이름","금액"\r\n"진선미","47830"');
});
test('권리자: 띄어쓰기만 다른 이름은 같은 사람', () => {
  assert.equal(nameKey('진 선미'), nameKey('진선미'));
  assert.deepEqual(newPayeeNames(['진 선미', '김하람', ' 김하람 ', ''], ['진선미', '허걸재']), ['김하람']);
  assert.ok(isEmail('a@b.co')); assert.ok(!isEmail('doyun@example')); assert.ok(isBirth6('800101')); assert.ok(!isBirth6('19800101'));
  assert.equal(contactState({ status: 'active', email: '', hasBirth: true }), 'need_email');
  assert.equal(contactState({ status: 'active', email: 'a@b.co', hasBirth: false }), 'need_birth');
  assert.equal(contactState({ status: 'stopped', email: 'a@b.co', hasBirth: true }), 'stopped');
  assert.equal(contactState({ status: 'active', email: 'a@b.co', hasBirth: true }), 'ok');
  assert.equal(contactState({ status: 'active', email: 'a@b.co', hasBirth: false, kind: 'company' }), 'ok');   // 법인은 생년월일 없이 (12/19)
});
test('저작권료: 시안의 10월 숫자와 같다', () => {
  const fx = JSON.parse(readFileSync(new URL('./royalty.fixture.json', import.meta.url)));
  const r = computeRoyalty(fx.sales['2026-10'], fx.rights, () => 1000);
  const exp = fx.expected['2026-10'];
  assert.equal(r.totalCopies, exp.totalCopies);
  assert.equal(r.totalPay, exp.totalPay);
  assert.equal(r.payees.find((p) => p.name === '진선미').pay, exp['진선미']);
  assert.equal(r.payees.find((p) => p.name === '안현순').pay, exp['안현순']);
  assert.equal(r.payees[0].name, '진선미');
  assert.equal(r.payees.reduce((a, p) => a + p.pay, 0), r.totalPay);
});
test('저작권료: 같은 역할 둘이 60:40이면 요율을 나눠 넣는다(작곡 8% → 4.8 · 3.2)', () => {
  const r = computeRoyalty({ X: 100 }, { X: [{ role: '작곡', name: 'A', rate: 4.8 }, { role: '작곡', name: 'B', rate: 3.2 }] }, () => 1000);
  assert.deepEqual(r.payees.map((p) => p.pay), [4800, 3200]);
});
test('ZIP: 한글 파일 이름 · CRC', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
  const z = zipBytes([{ name: '지급명세서_2026년10월_진선미.html', data: new TextEncoder().encode('x') }], new Date(2026, 10, 14, 9, 20));
  assert.equal(new DataView(z.buffer).getUint32(0, true), 0x04034b50);
  assert.equal(new DataView(z.buffer).getUint16(6, true), 0x0800);
  assert.equal(new DataView(z.buffer).getUint32(z.length - 22, true), 0x06054b50);
});

test('음역대 — 편성에서 파트를 나누고 높은 편을 가린다(P-10)', async () => {
  const { partsOf, partName, midiOf, isHigh, voiceName } = await import('../lib/range.mjs');
  const { PRODUCTS } = await import('../src/products.mjs');
  assert.deepEqual(partsOf('SATB'), ['S', 'A', 'T', 'B']); assert.deepEqual(partsOf('SSATB'), ['S1', 'S2', 'A', 'T', 'B']);
  assert.deepEqual(partsOf('TTBB'), ['T1', 'T2', 'B1', 'B2']); assert.equal(partsOf('SSAATTBB').length, 8); assert.deepEqual(partsOf('SA'), ['S', 'A']);
  assert.equal(partsOf('총보'), null); assert.equal(partsOf('피아노'), null); assert.equal(partName('S2'), '소프라노 2');
  assert.deepEqual(['SSATB', 'SSAA', 'TB', 'SAB', '총보'].map(voiceName), ['혼성 5부', '여성 4부', '남성 2부', '혼성 3부', '총보']);
  assert.equal(midiOf('C4'), 60); assert.equal(isHigh('S', 'A5'), true); assert.equal(isHigh('S', 'G5'), false);
  for (const p of PRODUCTS) { const ks = partsOf(p.voice); if (!ks) { assert.ok(!p.range, p.title); continue; }
    assert.deepEqual(p.range.map((x) => x[0]), ks, p.title); for (const [, lo, hi] of p.range) assert.ok(midiOf(lo) < midiOf(hi), p.title); }
});
