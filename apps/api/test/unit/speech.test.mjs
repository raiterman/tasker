import test from 'node:test';
import assert from 'node:assert/strict';
import { AZ_STT_PROMPT, STT_PRESETS, sttConfigs, fixTranscript, isNoise, soundsLike } from '../../src/parse.js';
test('Azerbaijani transcript fixes handle common ASR drift and stray scripts', () => {
  assert.equal(fixTranscript('Rəşada sabah xatırladı ki, ambar hesab at hazırlasın', 'az'), 'Rəşada sabah xatırlat ki, anbar hesabat hazırlasın');
  assert.equal(fixTranscript('tecili tapsiriq çerşembe günü 15 deqəqə', 'az'), 'təcili tapşırıq çərşənbə günü 15 dəqiqə');
  assert.equal(fixTranscript('heftelik zeng ve elave haber vakit', 'az'), 'həftəlik zəng ve əlavə xəbər vaxt');
  assert.equal(fixTranscript('Sabah saat 14:00-da hesabat привет göndər', 'az'), 'Sabah saat 14:00-da hesabat göndər');
  assert.ok(AZ_STT_PROMPT.includes('çərşənbə') && AZ_STT_PROMPT.includes('xatırlat') && AZ_STT_PROMPT.includes('tapşırıq'));
});
test('Groq free tier pairs whisper-large-v3-turbo with whisper-large-v3 fallback', () => {
  const cfgs = sttConfigs(null, { base_url: STT_PRESETS.groq.base_url, api_key: 'gsk_test_123', model: STT_PRESETS.groq.model });
  assert.equal(cfgs.length, 2);
  assert.equal(cfgs[0].model, 'whisper-large-v3-turbo');
  assert.equal(cfgs[1].model, 'whisper-large-v3');
  assert.equal(STT_PRESETS.local_az.model, 'hasan0v/whisper-turbo-az');
});
test('what a recogniser writes for silence is not speech', () => {
  for (const t of ['', ' ... ', 'Altyazı M.K.', 'İzlediğiniz için teşekkür ederim.', '[Music]', 'Субтитры сделал DimaTorzok', 'Thank you for watching!']) assert.equal(isNoise(t), true, t);
  for (const t of ['Anbar sayımı', 'Musiqi avadanlığını sabah yoxla', 'Altıda görüş', 'Altyazı hazırla', 'İzlədiyimiz videonu göndər', 'Thank Rashad for the report']) assert.equal(isNoise(t), false, t);
});
test('a mended text must be the same words', () => {
  assert.ok(soundsLike('Sabah 14:00-da sertifikat imtahanım var.', ['sabah on dörddə sertifika imtahanım var']));
  assert.ok(soundsLike('Rəşad hesabatı hazırlasın.', ['Rəşat hesabat hazırlasın']));
  assert.equal(soundsLike('Bu gün hava çox yaxşıdır, dostum', ['Rəşad hesabatı hazırlasın']), '');
  assert.equal(soundsLike('Rəşad', ['Rəşad hesabatı sabah hazırlasın və göndərsin']), '');
});
test('the day that was said stays', () => {
  assert.equal(soundsLike('Səhər saat 11-də görüş eləyək.', ['sabah saat ondakı görüşü yox on birdə eləyək']), '');
  assert.equal(soundsLike('Görüş saat 11-də olsun.', ['sabah görüş saat on birdə olsun']), '');
  assert.ok(soundsLike('Sabah saat 11-də görüş eləyək.', ['sabah saat ondakı görüşü yox on birdə eləyək']));
  assert.ok(soundsLike('Позвони клиенту в четверг.', ['позвони клиенту завтра нет в четверг']));
});
