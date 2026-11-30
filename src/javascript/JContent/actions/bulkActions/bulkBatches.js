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

const BULK_RESULT_FIELDS = 'saved unchanged failed { path name message code }';
const BULK_LOCKED_CODE = 'LOCKED';

/**
 * The document of a bulk mutation of jContent, for bulkRunOnServer.
 *
 * @param {string} field the name of the mutation, e.g. 'bulkTag'
 * @param {object} argumentTypes the type of each argument but `items`, e.g. {tags: '[String]!'}
 */
export const bulkServerMutation = (field, argumentTypes) => {
    const names = Object.keys(argumentTypes);
    const declarations = ['$items: [String]!', ...names.map(name => `$${name}: ${argumentTypes[name]}`)];
    const passed = ['items: $items', ...names.map(name => `${name}: $${name}`)];
    return parse(`mutation ${field}(${declarations.join(', ')}) { jcontent { ${field}(${passed.join(', ')}) { ${BULK_RESULT_FIELDS} } } }`);
};

/**
 * Runs a bulk mutation of jContent on many items, `batchSize` items per request, one request after
 * the other. The server checks, changes and saves each item on its own. Continues after a failed batch.
 *
 * @param {object} mutation a document of bulkServerMutation
 * @param {string} field the name of the mutation
 * @param {string[]} paths the items to change
 * @param {object} variables the arguments of the mutation but `items`
 * @param {function} onProgress called before the first batch and after each batch with `{done, total}`, in items
 * @param {object} signal an optional AbortSignal. Aborting never interrupts a running batch: it stops the run
 *        before the next batch starts, and the items of the batches that did not start are `notProcessed`.
 * @returns {Promise<{saved: string[], unchanged: string[], ignored: {path: string, name: (string|undefined), reason: string}[], failed: {path: string, name: (string|undefined), reason: string, code: (string|undefined)}[], notProcessed: string[]}>}
 *          `ignored` holds the locked items: the server leaves them alone
 */
export const bulkRunOnServer = async ({client, mutation, field, paths, variables = {}, batchSize = BULK_BATCH_SIZE, onProgress, signal}) => {
    const saved = [];
    const unchanged = [];
    const ignored = [];
    const failed = [];
    let done = 0;
    onProgress?.({done, total: paths.length});

    for (; done < paths.length && !signal?.aborted; done += batchSize) {
        const batch = paths.slice(done, done + batchSize);
        try {
            // eslint-disable-next-line no-await-in-loop
            const {data} = await client.mutate({mutation, variables: {...variables, items: batch}});
            const result = data?.jcontent?.[field];
            if (!result) {
                throw new Error();
            }

            saved.push(...result.saved);
            unchanged.push(...result.unchanged);
            result.failed.forEach(({path, name, message, code}) => (code === BULK_LOCKED_CODE ?
                ignored.push({path, ...(name ? {name} : {}), reason: message}) :
                failed.push({path, ...(name ? {name} : {}), reason: message, code})));
        } catch (error) {
            failed.push(...batch.map(path => failure({path}, error)));
        }

        onProgress?.({done: Math.min(done + batchSize, paths.length), total: paths.length});
    }

    return {saved, unchanged, ignored, failed, notProcessed: paths.slice(done)};
};
