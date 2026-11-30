import {DEFAULT_BULK_ACTIONS_MAX_ITEMS, getBulkActionsMaxItems, isOverBulkActionsLimit} from './bulkLimit';

describe('getBulkActionsMaxItems', () => {
    afterEach(() => {
        delete window.contextJsParameters;
    });

    it('should be 1000 without a configuration', () => {
        expect(DEFAULT_BULK_ACTIONS_MAX_ITEMS).toEqual(1000);
        expect(getBulkActionsMaxItems()).toEqual(1000);
        expect(getBulkActionsMaxItems({})).toEqual(1000);
    });

    it('should read the limit of the jContent configuration, which holds strings', () => {
        window.contextJsParameters = {config: {jcontent: {bulkActionsMaxItems: '250'}}};
        expect(getBulkActionsMaxItems()).toEqual(250);
    });

    it('should ignore a value that is not a positive integer', () => {
        ['abc', '0', '-5', '12.5', ''].forEach(bulkActionsMaxItems => {
            expect(getBulkActionsMaxItems({bulkActionsMaxItems})).toEqual(1000);
        });
    });
});

describe('isOverBulkActionsLimit', () => {
    it('should accept a selection up to the limit and refuse one over it', () => {
        expect(isOverBulkActionsLimit(1000)).toBe(false);
        expect(isOverBulkActionsLimit(1001)).toBe(true);
        expect(isOverBulkActionsLimit(3, 2)).toBe(true);
        expect(isOverBulkActionsLimit(2, 2)).toBe(false);
    });
});
