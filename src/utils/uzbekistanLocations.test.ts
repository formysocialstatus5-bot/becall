import test from 'node:test';
import assert from 'node:assert/strict';
import { UZBEKISTAN_REGIONS, DEFAULT_COMPANY, DEFAULT_PRODUCT, DEFAULT_QUANTITY, DEFAULT_UNIT_PRICE } from './calculations';
import {
  getAllRegionsList,
  getDistrictsForRegion,
  isDistrictInRegion,
} from './uzbekistanLocations';
import {
  buildTemplateStorageKey,
  getDefaultOperatorOrderTemplate,
  hasCustomOperatorTemplate,
  sanitizeOperatorOrderTemplate,
} from './operatorTemplate';

test('every region in UZBEKISTAN_REGIONS has a populated district list', () => {
  const allRegions = getAllRegionsList();
  assert.equal(allRegions.length, UZBEKISTAN_REGIONS.length);

  for (const region of UZBEKISTAN_REGIONS) {
    const districts = getDistrictsForRegion(region);
    assert.ok(districts.length >= 8, `${region} should list its districts`);
  }
});

test('getDistrictsForRegion handles apostrophe variants and short Toshkent alias', () => {
  const fargonaCurly = getDistrictsForRegion('Farg‘ona');
  const fargonaStraight = getDistrictsForRegion("Farg'ona");
  const fargonaBacktick = getDistrictsForRegion('Farg`ona');

  assert.deepEqual(fargonaStraight, fargonaCurly);
  assert.deepEqual(fargonaBacktick, fargonaCurly);
  assert.ok(fargonaCurly.includes('Marg‘ilon'));

  const toshkentFallback = getDistrictsForRegion('Toshkent');
  assert.ok(toshkentFallback.includes('Chilonzor'));

  assert.deepEqual(getDistrictsForRegion('Noma’lum viloyat'), []);
});

test('isDistrictInRegion enforces strict region-district pairing', () => {
  assert.equal(isDistrictInRegion('Qashqadaryo', 'Kitob'), true);
  assert.equal(isDistrictInRegion('Qashqadaryo', 'Urgut'), false);
  assert.equal(isDistrictInRegion('Samarqand', 'Urgut'), true);
  assert.equal(isDistrictInRegion('Samarqand', "Bulung'ur"), true);
  assert.equal(isDistrictInRegion('Toshkent viloyati', 'Chirchiq'), true);
  assert.equal(isDistrictInRegion('Toshkent shahri', 'Chirchiq'), false);
  assert.equal(isDistrictInRegion('', 'Kitob'), false);
});

test('operator template sanitization and custom detection handle defaults and overrides', () => {
  const base = getDefaultOperatorOrderTemplate('Sardor Sobirov');
  assert.equal(base.company, DEFAULT_COMPANY);
  assert.equal(base.product, DEFAULT_PRODUCT);
  assert.equal(base.specialist, 'Sardor Sobirov');
  assert.equal(base.quantity, DEFAULT_QUANTITY);
  assert.equal(base.unitPrice, DEFAULT_UNIT_PRICE);
  assert.equal(hasCustomOperatorTemplate(base, 'Sardor Sobirov'), false);

  const sanitizedInvalid = sanitizeOperatorOrderTemplate(
    {
      company: '   ',
      product: '  Universal Max Pro  ',
      quantity: -5,
      unitPrice: 0,
      defaultRegion: 'Samarqand',
      defaultDistrict: 'Urgut',
    },
    'Sardor Sobirov',
  );

  assert.equal(sanitizedInvalid.company, DEFAULT_COMPANY);
  assert.equal(sanitizedInvalid.product, 'Universal Max Pro');
  assert.equal(sanitizedInvalid.quantity, DEFAULT_QUANTITY);
  assert.equal(sanitizedInvalid.unitPrice, DEFAULT_UNIT_PRICE);
  assert.equal(sanitizedInvalid.defaultRegion, 'Samarqand');
  assert.equal(sanitizedInvalid.defaultDistrict, 'Urgut');
  assert.equal(hasCustomOperatorTemplate(sanitizedInvalid, 'Sardor Sobirov'), true);

  assert.equal(
    buildTemplateStorageKey('op/1 test'),
    'becall_operator_order_template_v1_op_1_test',
  );
});
