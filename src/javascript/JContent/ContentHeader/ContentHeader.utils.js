import {registry} from '@jahia/ui-extender';
import JContentConstants from '~/JContent/JContent.constants';

export const isSearchMode = mode => JContentConstants.mode.SEARCH === mode || JContentConstants.mode.SQL2SEARCH === mode;

/**
 * The choice of Bulk menu entries that applies to the current mode.
 *
 * Search results follow the accordion the search was started from; the search accordions carry no
 * choice of their own. That accordion is unknown when the search page is opened from its URL.
 */
export const getBulkActionsConfig = (mode, preSearchModeMemo) => {
    const accordionKey = (isSearchMode(mode) && preSearchModeMemo) || mode;
    const tableConfig = registry.get('accordionItem', accordionKey)?.tableConfig;
    return {
        bulkActionsTarget: tableConfig?.bulkActionsTarget,
        bulkActionKeys: tableConfig?.bulkActionKeys
    };
};
