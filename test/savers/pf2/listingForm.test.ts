import { describe, expect, it } from 'vitest';
import productFixture from '@/docs/savers/contracts/fixtures/business/product.json';
import { saversCopy } from '@/lib/savers/copy';
import {
  emptyListingForm,
  listingFormFromProduct,
  parseMoneyInput,
  publishErrorTarget,
  toCreateRequest,
  toDraftPatch,
  validateFoodDetails,
  validatePriceCollection,
  windowInstants,
  type ListingForm,
} from '@/lib/savers/listingForm';
import type { SaversErrorCode, SaversProduct } from '@/lib/saversTypes';

const MEL = 'Australia/Melbourne';

function filled(overrides: Partial<ListingForm> = {}): ListingForm {
  return {
    ...emptyListingForm('ITEM', 12),
    name: 'Chicken Sandwich',
    description: 'Fresh chicken, salad and mayo on a crusty roll.',
    categoryKey: 'SANDWICHES_WRAPS',
    foodType: 'READY_TO_EAT',
    storage: 'CHILLED',
    allergens: ['GLUTEN', 'EGG'],
    referencePrice: '9.00',
    saverPrice: '4.50',
    quantity: 10,
    windowDate: '2026-11-30',
    windowStart: '12:00',
    windowEnd: '14:00',
    foodDateType: 'USE_BY',
    foodDate: '2026-12-01',
    instructions: 'Keep chilled. Collect at the front counter.',
    ...overrides,
  };
}

describe('parseMoneyInput (user input → minor units)', () => {
  it.each([
    ['18', 1800],
    ['18.5', 1850],
    ['18.50', 1850],
    ['$4.50', 450],
    ['1,234.56', 123456],
    ['0.01', 1],
  ])('%s → %s', (text, minor) => expect(parseMoneyInput(text)).toBe(minor));

  it.each(['', 'abc', '1.234', '-1', '1.2.3'])('rejects %p', (text) => expect(parseMoneyInput(text)).toBeNull());
});

describe('validateFoodDetails (step 1)', () => {
  it('needs category, food type, name, description and storage', () => {
    expect(Object.keys(validateFoodDetails(emptyListingForm('BAG', 1))).sort()).toEqual(
      ['categoryKey', 'description', 'foodType', 'name', 'storage'].sort(),
    );
  });

  it('items need allergens or an explicit None', () => {
    expect(validateFoodDetails(filled({ allergens: [] })).allergens).toBe(saversCopy.listing.allergensRequired);
    expect(validateFoodDetails(filled({ allergens: [], allergensNone: true }))).toEqual({});
    expect(validateFoodDetails(filled())).toEqual({});
  });

  it('bags need no allergen list', () => {
    expect(validateFoodDetails(filled({ kind: 'BAG', allergens: [] }))).toEqual({});
  });
});

describe('validatePriceCollection (step 2, mirrors server checks only)', () => {
  it('passes a complete form', () => {
    expect(validatePriceCollection(filled())).toEqual({});
  });

  it('saver price must be below the reference price', () => {
    expect(validatePriceCollection(filled({ saverPrice: '9.00' })).saverPrice).toBe(saversCopy.listing.saverBelowReference);
    expect(validatePriceCollection(filled({ saverPrice: '0' })).saverPrice).toBe(saversCopy.listing.priceRequired);
  });

  it('quantity 1–999', () => {
    expect(validatePriceCollection(filled({ quantity: 0 })).quantity).toBeDefined();
    expect(validatePriceCollection(filled({ quantity: 1000 })).quantity).toBeDefined();
    expect(validatePriceCollection(filled({ quantity: 999 })).quantity).toBeUndefined();
  });

  it('needs the window and a food date unless not applicable', () => {
    expect(validatePriceCollection(filled({ windowStart: null })).window).toBe(saversCopy.listing.chooseWindow);
    expect(validatePriceCollection(filled({ foodDate: null })).foodDate).toBe(saversCopy.listing.chooseDate);
    expect(validatePriceCollection(filled({ foodDateType: 'NOT_APPLICABLE', foodDate: null }))).toEqual({});
  });
});

describe('windowInstants', () => {
  it('converts the site-local window to UTC', () => {
    expect(windowInstants(filled(), MEL)).toEqual({
      start: '2026-11-30T01:00:00.000Z',
      end: '2026-11-30T03:00:00.000Z',
    });
  });

  it('an end at or before the start ends the next day (cross-midnight)', () => {
    expect(windowInstants(filled({ windowStart: '22:00', windowEnd: '01:00' }), MEL)).toEqual({
      start: '2026-11-30T11:00:00.000Z',
      end: '2026-11-30T14:00:00.000Z',
    });
  });

  it('is null until date and both times are set', () => {
    expect(windowInstants(filled({ windowEnd: null }), MEL)).toBeNull();
  });
});

describe('toCreateRequest', () => {
  it('builds the B.3 create body with minor units and UTC times', () => {
    expect(toCreateRequest(filled(), MEL)).toEqual({
      siteId: 12,
      productId: null,
      saveAsProduct: true,
      kind: 'ITEM',
      name: 'Chicken Sandwich',
      description: 'Fresh chicken, salad and mayo on a crusty roll.',
      categoryKey: 'SANDWICHES_WRAPS',
      foodType: 'READY_TO_EAT',
      imageUrl: null,
      allergens: ['GLUTEN', 'EGG'],
      mayContainAllergens: false,
      typicalContents: [],
      storage: 'CHILLED',
      instructions: 'Keep chilled. Collect at the front counter.',
      referencePriceMinor: 900,
      saverPriceMinor: 450,
      quantityTotal: 10,
      maxPerCustomer: null,
      availableFrom: null,
      collectionStart: '2026-11-30T01:00:00.000Z',
      collectionEnd: '2026-11-30T03:00:00.000Z',
      foodDateType: 'USE_BY',
      foodDate: '2026-12-01',
      foodDateTime: null,
    });
  });

  it('sends no food date for NOT_APPLICABLE and a time only for USE_BY', () => {
    expect(toCreateRequest(filled({ foodDateType: 'NOT_APPLICABLE', foodDate: '2026-12-01' }), MEL).foodDate).toBeNull();
    expect(toCreateRequest(filled({ foodDateType: 'BEST_BEFORE', foodDateTime: '10:00' }), MEL).foodDateTime).toBeNull();
    expect(toCreateRequest(filled({ foodDateTime: '18:00' }), MEL).foodDateTime).toBe('18:00');
  });

  it('available-from in site time and max per customer', () => {
    const body = toCreateRequest(filled({ availableFromDate: '2026-11-30', availableFromTime: '10:30', maxPerCustomer: '2' }), MEL);
    expect(body.availableFrom).toBe('2026-11-29T23:30:00.000Z');
    expect(body.maxPerCustomer).toBe(2);
  });

  it('draft PATCH leaves out siteId, productId and kind and sends the version', () => {
    const patch = toDraftPatch(filled(), MEL, 3);
    expect(patch).not.toHaveProperty('siteId');
    expect(patch).not.toHaveProperty('productId');
    expect(patch).not.toHaveProperty('kind');
    expect(patch.version).toBe(3);
  });
});

describe('listingFormFromProduct ("List it", step 1 skipped)', () => {
  it('takes food details and default prices from the saved product', () => {
    const product = productFixture.response200 as unknown as SaversProduct;
    const form = listingFormFromProduct(product, 1);
    expect(form).toMatchObject({
      kind: product.kind,
      productId: product.id,
      name: product.name,
      categoryKey: product.categoryKey,
      storage: product.storage,
      referencePrice: (product.referencePriceMinor! / 100).toFixed(2),
      saverPrice: (product.saverPriceMinor! / 100).toFixed(2),
    });
    expect(validateFoodDetails(form)).toEqual({});
  });
});

describe('publishErrorTarget: every server code on publish maps to a field or banner', () => {
  const cases: [SaversErrorCode, Record<string, unknown>, string | undefined, string, boolean][] = [
    ['SAVERS_DISCOUNT_TOO_LOW', { minDiscountBps: 3000 }, 'saverPrice', 'Discount must be at least 30%', false],
    ['SAVERS_INVALID_PRICE', {}, 'saverPrice', saversCopy.listing.invalidPrice, false],
    ['SAVERS_INVALID_QUANTITY', {}, 'quantity', saversCopy.listing.invalidQuantity, false],
    ['SAVERS_INSUFFICIENT_STOCK', { available: 4 }, 'quantity', 'Only 4 left.', false],
    ['SAVERS_INVALID_WINDOW', {}, 'window', saversCopy.listing.invalidWindow, false],
    ['SAVERS_WINDOW_AFTER_USE_BY', { useBy: '2026-12-01' }, 'window', saversCopy.listing.windowAfterUseBy, false],
    ['SAVERS_DECLARATION_REQUIRED', {}, undefined, saversCopy.listing.declarationRequired, false],
    ['SAVERS_PAYOUT_NOT_READY', {}, undefined, saversCopy.listing.payoutNotReady, true],
    ['SAVERS_NOT_ACTIVATED', {}, undefined, saversCopy.listing.notActivated, true],
    ['SAVERS_TERMS_REQUIRED', {}, undefined, saversCopy.home.termsChanged, true],
    ['SAVERS_MARKET_NOT_LIVE', {}, undefined, "Saveful Savers isn't available here yet", false],
    ['SAVERS_MODULE_OFF', {}, undefined, 'Switch on Saveful Savers for this site first', false],
    ['SAVERS_VIEW_ONLY', {}, undefined, saversCopy.activation.readOnly, false],
  ];

  it.each(cases)('%s', (code, details, field, message, toActivation) => {
    const target = publishErrorTarget(code, details);
    expect(target.field).toBe(field);
    expect(target.message).toBe(message);
    expect(target.banner).toBe(true);
    expect(Boolean(target.toActivation)).toBe(Boolean(toActivation));
  });

  it('SAVERS_VIEW_ONLY makes the session read-only', () => {
    expect(publishErrorTarget('SAVERS_VIEW_ONLY').readOnly).toBe(true);
  });

  it('anything else is the generic message', () => {
    expect(publishErrorTarget(null).message).toBe(saversCopy.genericError);
  });
});
