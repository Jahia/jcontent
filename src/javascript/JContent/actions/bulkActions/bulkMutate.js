import {parse} from 'graphql';

export const BULK_BATCH_SIZE = 50;

const aliasOf = index => `n${index}`;

const failure = (item, error) => ({path: item.path, ...(item.name ? {name: item.name} : {}), reason: error?.message});

/**
 * Builds one mutation document that changes every item of a batch.
 *
 * @param {Array} items the items of the batch, each with a `path`
 * @param {function} buildItem (item, index) => {declarations: string[], variables: object, selection: string}.
 *        `selection` is the body of the item's `mutateNode`, its variables must be suffixed with `index`.
 * @param {string[]} sharedDeclarations variable declarations used by every item, e.g. '$type: JCRPropertyType!'
 */
export const buildBulkDocument = ({items, buildItem, sharedDeclarations = []}) => {
    const declarations = [...sharedDeclarations];
    const variables = {};
    const selections = items.map((item, index) => {
        const built = buildItem(item, index);
        declarations.push(`$path${index}: String!`, ...built.declarations);
        variables[`path${index}`] = item.path;
        Object.assign(variables, built.variables);
        return `${aliasOf(index)}: mutateNode(pathOrId: $path${index}) { ${built.selection} }`;
    });

    return {
        document: parse(`mutation bulkMutate(${declarations.join(', ')}) { jcr(workspace: EDIT) { ${selections.join(' ')} } }`),
        variables
    };
};

/**
 * Maps the errors of a batch to the items they belong to.
 * An error without an item alias in its path is a failure of the whole batch.
 *
 * @returns {{path: string, name: (string|undefined), reason: string}[]} the failed items, see BulkResult
 */
export const failedItems = (items, errors) => {
    if (!errors || errors.length === 0) {
        return [];
    }

    const byAlias = new Map(items.map((item, index) => [aliasOf(index), item]));
    const failed = new Map();
    errors.forEach(error => {
        const item = byAlias.get(error?.path?.[1]);
        const targets = item ? [item] : items;
        targets.forEach(target => {
            if (!failed.has(target.path)) {
                failed.set(target.path, failure(target, error));
            }
        });
    });
    return [...failed.values()];
};

/**
 * Reads something about many items, `batchSize` paths per request, one request after the other.
 *
 * @param {object} signal an optional AbortSignal: no request starts once it is aborted
 * @returns {Promise<Array>} the nodes of every batch that was read, in the order of `paths`
 */
export const queryInBatches = async ({client, query, paths, variables = {}, signal, batchSize = BULK_BATCH_SIZE}) => {
    const nodes = [];
    for (let start = 0; start < paths.length && !signal?.aborted; start += batchSize) {
        // eslint-disable-next-line no-await-in-loop
        const {data} = await client.query({query, variables: {...variables, paths: paths.slice(start, start + batchSize)}, fetchPolicy: 'network-only'});
        nodes.push(...(data?.jcr?.nodesByPath || []));
    }

    return nodes;
};

/**
 * Saves one change on many items, in batches of `batchSize` aliased `mutateNode` calls.
 * Continues after a failed item or a failed batch.
 *
 * @param {Array} items the items to change, each with a `path` and, for the report, an optional `name`
 * @param {function} onProgress called before the first batch and after each batch with `{done, total}`, in items
 * @param {object} signal an optional AbortSignal. Aborting never interrupts a running batch: it stops the run
 *        before the next batch starts, and the items of the batches that did not start are `notProcessed`.
 * @returns {Promise<{saved: string[], failed: {path: string, name: (string|undefined), reason: string}[], notProcessed: string[]}>}
 */
export const bulkMutate = async ({client, items, buildItem, sharedDeclarations = [], sharedVariables = {}, batchSize = BULK_BATCH_SIZE, onProgress, signal}) => {
    const saved = [];
    const failed = [];
    let done = 0;
    onProgress?.({done, total: items.length});

    for (; done < items.length && !signal?.aborted; done += batchSize) {
        const batch = items.slice(done, done + batchSize);
        const {document, variables} = buildBulkDocument({items: batch, buildItem, sharedDeclarations});
        let batchFailures;
        try {
            // eslint-disable-next-line no-await-in-loop
            const result = await client.mutate({mutation: document, variables: {...sharedVariables, ...variables}, errorPolicy: 'all'});
            batchFailures = failedItems(batch, result?.errors);
        } catch (error) {
            batchFailures = batch.map(item => failure(item, error));
        }

        const failedPaths = new Set(batchFailures.map(({path}) => path));
        failed.push(...batchFailures);
        saved.push(...batch.map(item => item.path).filter(path => !failedPaths.has(path)));
        onProgress?.({done: Math.min(done + batchSize, items.length), total: items.length});
    }

    return {saved, failed, notProcessed: items.slice(done).map(item => item.path)};
};
