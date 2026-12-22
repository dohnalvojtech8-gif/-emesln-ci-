import { describe, expect, it } from 'vitest';
import { listSum, parseProduct, parseProducts, productText, sameName, splitByOwner, wordsToNumbers } from '../lib/shopping';
import { rankGuesses } from '../shopping/recognize';

describe('rychlé přidání produktu', () => {
  it.each([
    ['máslo 55', 'Máslo', '', 5500],
    ['2x mléko 49,90', 'Mléko', '2 ks', 4990],
    ['rýže 1 kg 45 Kč', 'Rýže', '1 kg', 4500],
    ['10 vajec', 'Vajec', '10 ks', null],
    ['prací gel za 249', 'Prací gel', '', 24900],
    ['toaletní papír', 'Toaletní papír', '', null],
    ['mléko 1,5 l', 'Mléko', '1,5 l', null],
    ['káva 3 v 1', 'Káva 3 v 1', '', null],
  ])('%s', (text, name, quantity, price) => expect(parseProduct(text)).toEqual({ name, quantity, price }));
  it('bez názvu nic nepřidá', () => {
    expect(parseProduct('55')).toBeNull();
    expect(parseProduct('  ')).toBeNull();
  });
  it('rozdělí víc produktů, desetinnou čárku ne', () => {
    expect(parseProducts('máslo 54,90, chleba a dvě mléka').map(productText)).toEqual(['Máslo, 54,90 Kč', 'Chleba', 'Mléka, 2 ks']);
  });
  it('čísla řečená slovy', () => {
    expect(wordsToNumbers('máslo padesát pět')).toBe('máslo 55');
    expect(wordsToNumbers('televize sto dvacet pět korun')).toBe('televize 125 korun');
    expect(wordsToNumbers('dva rohlíky')).toBe('2 rohlíky');
  });
  it('stejný název bez ohledu na velikost a háčky', () => expect(sameName(' MÁSLO', 'maslo')).toBe(true));
});

describe('součty a rozdělení nákupu', () => {
  const item = (price: number | null, bought = false, for_user_id: string | null = null) => ({ price, bought, for_user_id });
  it('dokud nic není v košíku, počítá celý seznam', () => {
    expect(listSum([item(100), item(null), item(250)]).sum).toBe(350);
    expect(listSum([item(100, true), item(250)]).sum).toBe(100);
  });
  it('osobní věci platí vlastník, zbytek rovným dílem a součet přesně sedí', () => {
    const split = splitByOwner([item(10000), item(5000, false, 'b')], 14900, ['a', 'b', 'c'])!;
    expect(split.values).toEqual({ a: '33', b: '83', c: '33' });
    const odd = splitByOwner([item(5000, false, 'b')], 15001, ['a', 'b', 'c'])!;
    const sum = Object.values(odd.values).reduce((a, v) => a + Math.round(Number(v.replace(/\s/g, '').replace(',', '.')) * 100), 0);
    expect(sum).toBe(15001);
  });
  it('bez osobních věcí nebo se slevou pod jejich cenu nic nenavrhne', () => {
    expect(splitByOwner([item(100)], 100, ['a', 'b'])).toBeNull();
    expect(splitByOwner([item(500, false, 'a')], 400, ['a', 'b'])).toBeNull();
  });
});

describe('tipy z fotky', () => {
  const labels = [{ name: 'banana', score: 0.7 }, { name: 'lemon', score: 0.2 }, { name: 'fig', score: 0.01 }];
  it('naučený produkt má přednost, málo jistý tip se neukáže', () => {
    expect(rankGuesses([1, 0], [{ name: 'Bio banány', print: [0.9, 0.1] }, { name: 'Mýdlo', print: [0, 1] }], labels)).toEqual(['Bio banány', 'Banány', 'Citrony']);
  });
  it('bez podobné fotky zůstane obecný tip nebo nic', () => {
    expect(rankGuesses([1, 0], [], labels)).toEqual(['Banány', 'Citrony']);
    expect(rankGuesses([1, 0], [{ name: 'Mýdlo', print: [0, 1] }], [])).toEqual([]);
  });
});
