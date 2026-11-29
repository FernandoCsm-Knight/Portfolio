import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACERTOS_MAX,
  COMBO_MAX,
  DURACAO_S,
  INTERVALO_MINIMO_ESBARRAO_S,
  pontosEsbarraoNoTempo,
  pontosNoTempo,
  pontuar,
  validarAcertos,
} from '../shared/gameScoring.js';

test('acerto vale mais quanto mais fundo', () => {
  assert.equal(pontosNoTempo(0), 10);
  assert.equal(pontosNoTempo(DURACAO_S / 2), 30);
  assert.equal(pontosNoTempo(DURACAO_S), 50);
  assert.equal(pontosNoTempo(DURACAO_S + 10), 50);
});

test('partida sem acertos vale zero', () => {
  assert.deepEqual(pontuar([]), { pontos: 0, maiorCombo: 0 });
});

test('acertos espaçados não encadeiam combo', () => {
  const { pontos, maiorCombo } = pontuar([0, 10]);
  assert.equal(maiorCombo, 1);
  assert.equal(pontos, pontosNoTempo(0) + pontosNoTempo(10));
});

test('acertos próximos multiplicam até o teto', () => {
  const acertos = [0, 1, 2, 3, 4, 5, 6];
  const { pontos, maiorCombo } = pontuar(acertos);
  assert.equal(maiorCombo, 7);
  const esperado = acertos.reduce(
    (soma, t, i) => soma + pontosNoTempo(t) * Math.min(i + 1, COMBO_MAX),
    0,
  );
  assert.equal(pontos, esperado);
});

test('intervalo maior que a janela zera o combo', () => {
  const { maiorCombo } = pontuar([0, 1, 2, 10, 11]);
  assert.equal(maiorCombo, 3);
});

test('esbarrão vale metade do torpedo', () => {
  assert.equal(pontosEsbarraoNoTempo(0), 5);
  assert.equal(pontosEsbarraoNoTempo(DURACAO_S), 25);
  assert.deepEqual(pontuar([], [10]), { pontos: pontosEsbarraoNoTempo(10), maiorCombo: 1 });
});

test('torpedos e esbarrões encadeiam o mesmo combo', () => {
  /* t=0 torpedo (×1), t=1 esbarrão (×2), t=2 torpedo (×3) */
  const { pontos, maiorCombo } = pontuar([0, 2], [1]);
  assert.equal(maiorCombo, 3);
  assert.equal(pontos, pontosNoTempo(0) * 1 + pontosEsbarraoNoTempo(1) * 2 + pontosNoTempo(2) * 3);
});

test('empate de instante: torpedo conta antes do esbarrão', () => {
  const { pontos } = pontuar([5], [5]);
  assert.equal(pontos, pontosNoTempo(5) * 1 + pontosEsbarraoNoTempo(5) * 2);
});

test('esbarrões aceitam vários no mesmo instante, mas não fora de ordem', () => {
  assert.equal(validarAcertos([3, 3, 3.01], INTERVALO_MINIMO_ESBARRAO_S), true);
  assert.equal(validarAcertos([3, 2.9], INTERVALO_MINIMO_ESBARRAO_S), false);
  assert.equal(validarAcertos([3, 3]), false);
});

test('valida acertos plausíveis', () => {
  assert.equal(validarAcertos([]), true);
  assert.equal(validarAcertos([0.5, 1.2, 3, 89.9]), true);
});

test('recusa tempos fora de ordem, rápidos demais ou fora da partida', () => {
  assert.equal(validarAcertos([2, 1]), false);
  assert.equal(validarAcertos([1, 1.05]), false);
  assert.equal(validarAcertos([-1]), false);
  assert.equal(validarAcertos([DURACAO_S + 1]), false);
  assert.equal(validarAcertos([Number.NaN]), false);
  assert.equal(validarAcertos(['3']), false);
  assert.equal(validarAcertos(null), false);
});

test('recusa mais acertos que o teto da partida', () => {
  const demais = Array.from({ length: ACERTOS_MAX + 1 }, (_, i) => i * 0.2);
  assert.equal(validarAcertos(demais), false);
});
