import {registry} from '@jahia/ui-extender';
import {getBulkActionsConfig, isSearchMode} from './ContentHeader.utils';

jest.mock('@jahia/ui-extender', () => ({
    registry: {get: jest.fn()}
}));

const accordions = {
    search: {tableConfig: {availableModes: ['flatList']}},
    sql2Search: {tableConfig: {availableModes: ['flatList']}},
    'content-folders': {tableConfig: {}},
    'my-accordion': {tableConfig: {bulkActionKeys: ['myBulkAction'], bulkActionsTarget: ['bulkActions', 'myBulkActions']}},
    'no-bulk-accordion': {tableConfig: {bulkActionKeys: []}},
    'no-table-accordion': {}
};

describe('ContentHeader.utils', () => {
    beforeEach(() => {
        registry.get.mockImplementation((type, key) => (type === 'accordionItem' ? accordions[key] : undefined));
    });

    describe('isSearchMode', () => {
        it('should recognize both search modes', () => {
            expect(isSearchMode('search')).toBe(true);
            expect(isSearchMode('sql2Search')).toBe(true);
            expect(isSearchMode('content-folders')).toBe(false);
        });
    });

    describe('getBulkActionsConfig', () => {
        it('should read the choice of the current accordion', () => {
            expect(getBulkActionsConfig('my-accordion', '')).toEqual({
                bulkActionKeys: ['myBulkAction'],
                bulkActionsTarget: ['bulkActions', 'myBulkActions']
            });
        });

        it('should leave the choice undefined when the accordion does not choose', () => {
            expect(getBulkActionsConfig('content-folders', '')).toEqual({bulkActionKeys: undefined, bulkActionsTarget: undefined});
            expect(getBulkActionsConfig('no-table-accordion', '')).toEqual({bulkActionKeys: undefined, bulkActionsTarget: undefined});
            expect(getBulkActionsConfig('unknown', '')).toEqual({bulkActionKeys: undefined, bulkActionsTarget: undefined});
        });

        it.each(['search', 'sql2Search'])('should apply the choice of the accordion a %s was started from', mode => {
            expect(getBulkActionsConfig(mode, 'my-accordion')).toEqual({
                bulkActionKeys: ['myBulkAction'],
                bulkActionsTarget: ['bulkActions', 'myBulkActions']
            });
        });

        it('should keep an empty choice in the search results', () => {
            expect(getBulkActionsConfig('search', 'no-bulk-accordion').bulkActionKeys).toEqual([]);
        });

        it.each(['', undefined])('should not choose in search mode when the originating accordion is unknown (%p)', preSearchModeMemo => {
            expect(getBulkActionsConfig('search', preSearchModeMemo)).toEqual({bulkActionKeys: undefined, bulkActionsTarget: undefined});
            expect(registry.get).toHaveBeenLastCalledWith('accordionItem', 'search');
        });

        it('should ignore the accordion of a previous search outside search mode', () => {
            expect(getBulkActionsConfig('content-folders', 'my-accordion')).toEqual({bulkActionKeys: undefined, bulkActionsTarget: undefined});
        });
    });
});
