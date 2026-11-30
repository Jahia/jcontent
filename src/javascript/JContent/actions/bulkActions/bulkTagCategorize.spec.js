import {print} from 'graphql';
import {BULK_VALUE_FIELDS, BULK_VALUE_MODES, canApplyValues, valuesRun} from './bulkTagCategorize';

describe('valuesRun', () => {
    it('should tag with the mutation of the tags, each tag once', () => {
        const {field, mutation, variables} = valuesRun({field: BULK_VALUE_FIELDS.tag, mode: BULK_VALUE_MODES.ADD, chosen: ['sport', 'sport', 'news'], language: 'en'});
        expect(field).toEqual('bulkTag');
        expect(print(mutation).replace(/\s+/g, ' ')).toContain('bulkTag(items: $items, tags: $tags, mode: $mode, language: $language)');
        expect(variables).toEqual({tags: ['sport', 'news'], mode: 'ADD', language: 'en'});
    });

    it('should categorize with the mutation of the categories', () => {
        const {field, mutation, variables} = valuesRun({field: BULK_VALUE_FIELDS.categorize, mode: BULK_VALUE_MODES.REMOVE, chosen: ['uuid-1'], language: 'fr'});
        expect(field).toEqual('bulkCategorize');
        // The printer breaks a long list of arguments over several lines, without commas.
        expect(print(mutation).replace(/[\s,]+/g, ' ')).toContain('bulkCategorize( items: $items categories: $categories mode: $mode language: $language )');
        expect(variables).toEqual({categories: ['uuid-1'], mode: 'REMOVE', language: 'fr'});
    });

    it('should replace with nothing to clear the items', () => {
        expect(valuesRun({field: BULK_VALUE_FIELDS.tag, mode: BULK_VALUE_MODES.REPLACE, chosen: [], language: 'en'}).variables)
            .toEqual({tags: [], mode: 'REPLACE', language: 'en'});
    });
});

describe('canApplyValues', () => {
    it('should let replace clear the items and need a value otherwise', () => {
        expect(canApplyValues({mode: BULK_VALUE_MODES.REPLACE, chosen: []})).toBe(true);
        expect(canApplyValues({mode: BULK_VALUE_MODES.ADD, chosen: []})).toBe(false);
        expect(canApplyValues({mode: BULK_VALUE_MODES.REMOVE, chosen: ['x']})).toBe(true);
    });
});
