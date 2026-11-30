import {BULK_VALUE_FIELDS, BULK_VALUE_MODES, canApplyValues, finalValues, planValues, valueFieldItem} from './bulkTagCategorize';

describe('finalValues', () => {
    it('should add without duplicates and keep the order', () => {
        expect(finalValues({mode: BULK_VALUE_MODES.ADD, held: ['sport', 'event'], chosen: ['event', 'news']}))
            .toEqual(['sport', 'event', 'news']);
    });

    it('should replace', () => {
        expect(finalValues({mode: BULK_VALUE_MODES.REPLACE, held: ['sport'], chosen: ['archive', 'archive']}))
            .toEqual(['archive']);
    });

    it('should remove', () => {
        expect(finalValues({mode: BULK_VALUE_MODES.REMOVE, held: ['sport', 'event'], chosen: ['sport']}))
            .toEqual(['event']);
    });
});

describe('planValues', () => {
    const nodes = [
        {path: '/a', displayName: 'Item A', property: {values: ['sport']}},
        {path: '/b', displayName: 'Item B', property: null}
    ];

    it('should report an item that does not change as unchanged, and not write it', () => {
        const plan = planValues({paths: ['/a', '/b'], nodes, mode: BULK_VALUE_MODES.ADD, chosen: ['sport']});
        expect(plan.toWrite).toEqual([{path: '/b', name: 'Item B', before: [], values: ['sport']}]);
        expect(plan.unchanged).toEqual(['/a']);
    });

    it('should write an item whose values are removed', () => {
        const plan = planValues({paths: ['/a', '/b'], nodes, mode: BULK_VALUE_MODES.REMOVE, chosen: ['sport']});
        expect(plan.toWrite).toEqual([{path: '/a', name: 'Item A', before: ['sport'], values: []}]);
        expect(plan.unchanged).toEqual(['/b']);
    });

    it('should account for every selected item', () => {
        const plan = planValues({paths: ['/a', '/b', '/c'], nodes, mode: BULK_VALUE_MODES.REPLACE, chosen: ['sport']});
        expect(plan.toWrite.map(item => item.path)).toEqual(['/b', '/c']);
        expect(plan.unchanged).toEqual(['/a']);
    });
});

describe('valueFieldItem', () => {
    it('should add the mixin and set the values', () => {
        const built = valueFieldItem({path: '/a', values: ['x']})(2, BULK_VALUE_FIELDS.tag);
        expect(built.selection).toContain('addMixins(mixins: ["jmix:tagged"])');
        expect(built.selection).toContain('setValues(type: $type, values: $values2)');
        expect(built.variables).toEqual({values2: ['x']});
    });

    it('should delete the property when no value is left', () => {
        const built = valueFieldItem({path: '/a', values: []})(0, BULK_VALUE_FIELDS.categorize);
        expect(built.selection).toEqual('mutateProperty(name: $property) { delete }');
    });
});

describe('canApplyValues', () => {
    it('should let replace clear the items and need a value otherwise', () => {
        expect(canApplyValues({mode: BULK_VALUE_MODES.REPLACE, chosen: []})).toBe(true);
        expect(canApplyValues({mode: BULK_VALUE_MODES.ADD, chosen: []})).toBe(false);
        expect(canApplyValues({mode: BULK_VALUE_MODES.REMOVE, chosen: ['x']})).toBe(true);
    });
});
