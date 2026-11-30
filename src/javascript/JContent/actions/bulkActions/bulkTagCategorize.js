import {bulkServerMutation} from './bulkBatches';

export const BULK_VALUE_FIELDS = {
    tag: {
        key: 'tag',
        property: 'j:tagList',
        isReference: false,
        mutationField: 'bulkTag',
        valuesArgument: 'tags'
    },
    categorize: {
        key: 'categorize',
        property: 'j:defaultCategory',
        isReference: true,
        mutationField: 'bulkCategorize',
        valuesArgument: 'categories'
    }
};

export const BULK_VALUE_MODES = {
    ADD: 'add',
    REPLACE: 'replace',
    REMOVE: 'remove'
};

/**
 * The arguments of bulkRunOnServer that tag or categorize the items.
 *
 * @param field an entry of BULK_VALUE_FIELDS
 * @param mode a value of BULK_VALUE_MODES
 * @param chosen the tags, or the uuids of the categories
 * @param language the language the names of the failed items are read in
 */
export const valuesRun = ({field, mode, chosen, language}) => ({
    field: field.mutationField,
    mutation: bulkServerMutation(field.mutationField, {
        [field.valuesArgument]: '[String]!',
        mode: 'JContentBulkValuesMode!',
        language: 'String'
    }),
    variables: {[field.valuesArgument]: [...new Set(chosen)], mode: mode.toUpperCase(), language}
});

/** Whether the dialog can apply: replacing with nothing clears the items, the other modes need a value. */
export const canApplyValues = ({mode, chosen}) => mode === BULK_VALUE_MODES.REPLACE || chosen.length > 0;
