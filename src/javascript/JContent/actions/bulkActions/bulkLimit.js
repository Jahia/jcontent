export const DEFAULT_BULK_ACTIONS_MAX_ITEMS = 1000;

/**
 * The most items one bulk action changes in one run: `bulkActionsMaxItems` of the
 * `org.jahia.modules.jcontent` configuration, 1000 when it is absent or not a positive integer.
 */
export const getBulkActionsMaxItems = (config = window.contextJsParameters?.config?.jcontent) => {
    const configured = Number(config?.bulkActionsMaxItems);
    return Number.isInteger(configured) && configured > 0 ? configured : DEFAULT_BULK_ACTIONS_MAX_ITEMS;
};

/** Whether a selection of `count` items is too large for a bulk action. */
export const isOverBulkActionsLimit = (count, max = getBulkActionsMaxItems()) => count > max;
