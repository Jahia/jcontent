/**
 * What a bulk action did, as plain data: the client-side actions build it, and a server-side
 * action can return it as is.
 *
 * @typedef {object} BulkResult
 * @property {string[]|number} saved the paths of the changed items, or their count
 * @property {string[]|number} [unchanged] the items left alone because they were already in the wanted state
 * @property {{path: string, name: (string|undefined), reason: (string|undefined)}[]} [failed] the items that could
 *           not be changed: `name` is the display name, the report shows `path` without it; `reason` is the
 *           message of the server
 * @property {{path: string, name: (string|undefined), reason: (string|undefined)}[]} [ignored] the items left alone
 *           because they are locked
 * @property {string[]|number} [notProcessed] the items that were not attempted because the run was stopped
 */

const countOf = value => (Array.isArray(value) ? value.length : Number(value) || 0);

/**
 * The counts of a BulkResult. `isQuiet` tells that every item was dealt with, none was ignored and none failed:
 * a notification is then enough.
 *
 * @param {BulkResult} result
 */
export const summarizeBulkResult = ({saved, unchanged, ignored, failed, notProcessed} = {}) => {
    const counts = {
        saved: countOf(saved),
        unchanged: countOf(unchanged),
        ignored: countOf(ignored),
        failed: countOf(failed),
        notProcessed: countOf(notProcessed)
    };
    return {...counts, isQuiet: counts.ignored === 0 && counts.failed === 0 && counts.notProcessed === 0};
};
