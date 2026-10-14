/*
 * Builds the row tree the publication dialog renders, from the flat item list returned
 * by `publication.infos`.
 *
 * The server returns a flat list on purpose: core has no parent pointer, and references pulled
 * into a publication are not descendants of the root that pulled them in. Turning that back
 * into something an editor can read is this file's whole job, and it answers one question —
 * why is each of these things in my publication?
 *
 * Two relationships put a row under another:
 *   - containment: an item sits under the nearest ANCESTOR that is also in the list. Containers
 *     nobody touched (a page's `main`, a list node) never appear, so the tree reads in the terms
 *     the editor works in rather than in storage terms.
 *   - reference: core pulled it in because something points at it, so it sits under whatever
 *     points at it, marked as a reference. When that caller is not itself being published it is
 *     synthesized, because "this image, because that item calls it" is the only useful thing to
 *     say about it.
 *
 * Structural rows carry no item: they are never publishable, never selectable and never sent in
 * `itemIds`.
 */

const STRUCTURAL_ID_PREFIX = 'structural:';

const basename = path => (path || '').split('/').filter(Boolean).pop() || path;

const parentPath = path => {
    const at = (path || '').lastIndexOf('/');
    return at > 0 ? path.slice(0, at) : path;
};

const isInside = (path, ancestorPath) => path === ancestorPath || path.startsWith(`${ancestorPath}/`);

const siteRelativeSegments = path => {
    const segments = (path || '').split('/').filter(Boolean);
    // /sites/<siteKey>/<area>/...
    return segments[0] === 'sites' ? segments.slice(2) : segments;
};

/*
 * Content stored outside the page tree — shared content under /contents, media under /files.
 * Core hands each referenced one back as a publication root of its own, so a top-level row for
 * it says nothing about where it lives or why it is there.
 */
const OUT_OF_PAGE_AREAS = ['contents', 'files'];
const MEDIA_AREA = 'files';

export const isStoredOutsidePages = path => OUT_OF_PAGE_AREAS.includes(siteRelativeSegments(path)[0]);

export const isMedia = path => siteRelativeSegments(path)[0] === MEDIA_AREA;

/**
 * "contents / agencies" — the folder trail an editor would follow to find the item, with the
 * /sites/<siteKey> prefix dropped because it is the same for everything on screen.
 */
const folderTrail = path => siteRelativeSegments(path).join(' / ') || path;

/*
 * The column descriptors reused from the content table read the node's own fields and do
 * not guard them: PublicationStatus does `node.aggregatedPublicationInfo.publicationStatus`
 * then `node.operationsSupport.publication`, and CellStatus does `node.primaryNodeType.name`.
 * A row without a node therefore throws during render, which unmounts the dialog.
 *
 * Two kinds of row have no node: a structural row, and an item whose node the server could not
 * resolve (the contract allows `node: null` for LIVE-only entries). Both get this stub.
 * `operationsSupport.publication: false` makes PublicationStatus render nothing at all, which
 * is the honest result for a row that is not a publishable item.
 */
const DEFAULT_FALLBACK_TYPE = 'jnt:contentFolder';

/**
 * Jahia serves a node type's icon under its name with the colon swapped for an underscore, which
 * is how a real NodeFields response reports it.
 */
const iconFor = typeName => `/modules/assets/icons/${(typeName || DEFAULT_FALLBACK_TYPE).replace(':', '_')}`;

const nodeFallback = ({path, displayName, nodeType}) => ({
    name: basename(path),
    displayName,
    // A real icon path, not null: NodeIcon does `icon.includes('.png')` without guarding.
    // The type matters as well as the icon — a page must not be drawn as a folder.
    primaryNodeType: {
        name: nodeType?.name || DEFAULT_FALLBACK_TYPE,
        displayName: '',
        icon: nodeType?.icon || iconFor(nodeType?.name)
    },
    mixinTypes: [],
    operationsSupport: {lock: false, markForDeletion: false, publication: false},
    aggregatedPublicationInfo: {publicationStatus: 'PUBLISHED', existsInLive: true},
    subNodes: null,
    lockOwner: null,
    wipStatus: null,
    wipLangs: null,
    ancestors: [],
    lastPublished: null,
    lastPublishedBy: null,
    lastModified: null,
    lastModifiedBy: null
});

/**
 * Flattens one item into a react-table row.
 *
 * Fallback first, node second, item last: the node wins where it has a value, but any field it
 * is missing still has a safe default, and the item's own `id`, `nodePath` and
 * `publicationStatus` win over both — the reused cells read `row.original.displayName`, not
 * `row.original.node.displayName`.
 */
const toRow = item => ({
    ...nodeFallback({path: item.nodePath, displayName: item.nodeTitle, nodeType: {name: item.nodeTypeName}}),
    ...(item.node || {}),
    ...item,
    path: item.nodePath,
    displayName: item.node?.displayName || item.nodeTitle,
    subRows: [],
    openable: false,
    hasSubRows: false,
    isRootRow: false,
    isSynthetic: false,
    isReference: false
});

/**
 * A row that exists only to hold the tree together: a publication root core dropped from the
 * list because it is already published, a folder naming where shared content lives, or the
 * content item that calls a reference without being published itself.
 *
 * Never publishable, never in `itemIds` — it is not an item.
 */
const toStructuralRow = ({path, displayName, nodeType, index}) => ({
    ...nodeFallback({path, displayName, nodeType}),
    id: `${STRUCTURAL_ID_PREFIX}${path}`,
    nodeIdentifier: null,
    path,
    nodePath: path,
    displayName,
    nodeTitle: displayName,
    publicationRootNodePath: path,
    publicationRootNodePathIndex: index === undefined ? Number.MAX_SAFE_INTEGER : index,
    publishable: false,
    allowedToPublishWithoutWorkflow: false,
    subRows: [],
    openable: true,
    hasSubRows: true,
    isRootRow: true,
    isSynthetic: true,
    isReference: false
});

export const isSyntheticRow = row => Boolean(row?.isSynthetic);

/**
 * The nodes pointing at this item. Core does not record which node pulled a reference into a
 * publication, so this is the only thing that can answer the publisher's question about an item
 * they never chose: which content calls it.
 */
const referrersOf = row => (row.node?.references?.nodes || [])
    .map(entry => entry.node)
    .filter(entry => entry?.path);

/**
 * The nearest row containing this path. Containers nobody modified are simply not in the list,
 * so they are skipped without having to know which node types are structural.
 */
const nearestAncestor = (path, candidatePaths) => candidatePaths
    .filter(candidate => candidate !== path && isInside(path, candidate))
    .sort((a, b) => b.length - a.length)[0];

/**
 * @param {Array} items flat `PublicationInfoItem[]` as returned by the server
 * @param {Array} requestedUuids the nodes the publisher acted on
 * @returns {{rows: Array, flat: Array}} `rows` is nested for react-table; `flat` holds every
 * real item and is what selection counts and the mutation payload are derived from. Never count
 * over the rendered rows: `useExpandedControlled` reassigns `instance.rows` to the expanded
 * subset, so collapsed items would silently drop out.
 */
export const buildPublicationTree = (items, requestedUuids) => {
    // Only the nodes the publisher actually acted on are locked into the publication. Core calls
    // every pulled-in reference a "publication root" of its own, so locking every parent would
    // wrongly freeze content the publisher never chose — a referenced realtor, say — and leave
    // them unable to drop it.
    const locked = new Set(requestedUuids || []);
    const flat = (items || []).map(toRow).map(row => ({
        ...row,
        isLockedRow: Boolean(row.nodeIdentifier && locked.has(row.nodeIdentifier))
    }));

    const byPath = new Map(flat.map(row => [row.nodePath, row]));
    const structural = new Map();
    const parentOf = new Map();
    const requestedPaths = flat.filter(row => row.isLockedRow).map(row => row.nodePath);

    const ensureStructural = spec => {
        if (!byPath.has(spec.path) && !structural.has(spec.path)) {
            structural.set(spec.path, toStructuralRow(spec));
        }

        return byPath.get(spec.path) || structural.get(spec.path);
    };

    // 1. Items core pulled in by itself: a publication root of its own, outside the page tree,
    //    that the publisher never named. Core chases references transitively and without bound,
    //    so publishing one folder can surface an unrelated-looking second one — realtors turning
    //    up under a publication of agencies. Each belongs under whatever points at it.
    //
    //    Only content outside the page tree moves: a page pulled into a publication is a
    //    destination in its own right, not a dependency of whatever happens to link to it.
    const references = flat.filter(row =>
        isStoredOutsidePages(row.nodePath) &&
        row.nodePath === row.publicationRootNodePath &&
        !row.isLockedRow &&
        !requestedPaths.some(path => isInside(row.nodePath, path)) &&
        referrersOf(row).length > 0
    );

    // Whether hanging `row` under `hostPath` would close a loop. References run both ways often
    // enough - an agency naming its realtor, the realtor naming its agency - and a loop here is
    // a row that is its own ancestor, which renders until the stack runs out.
    const leadsBackTo = (row, hostPath) => {
        const seen = new Set();
        let current = hostPath;

        while (current) {
            if (current === row.nodePath || seen.has(current)) {
                return true;
            }

            seen.add(current);
            const host = byPath.get(current) || structural.get(current);
            current = host && parentOf.get(host.id);
        }

        return false;
    };

    references.forEach(row => {
        const referrer = referrersOf(row)[0];

        if (isInside(referrer.path, row.nodePath) || leadsBackTo(row, referrer.path)) {
            return;
        }

        row.isReference = true;
        ensureStructural({
            path: referrer.path,
            displayName: referrer.displayName || basename(referrer.path),
            index: row.publicationRootNodePathIndex
        });
        parentOf.set(row.id, referrer.path);
    });

    // 2. Everything else sits under the nearest ancestor that is also on screen. When there is
    //    none, the publication root core reported tops that branch — the page that was
    //    published, or the folder the shared content lives in.
    // A branch top has no parent by construction: it is the publication root core reported, or
    // the folder shared content is filed in. Naming an out-of-page top by its whole trail -
    // "contents / agencies" rather than "agencies" - saves a row per level and still says where
    // the editor would go looking.
    const topAt = (path, {displayName, nodeType, index}) => {
        const top = ensureStructural({path, displayName, nodeType, index});
        if (top.isSynthetic) {
            parentOf.set(top.id, undefined);
        }

        return top.nodePath;
    };

    const anchorFor = row => {
        const rootPath = row.publicationRootNodePath;

        if (rootPath && rootPath !== row.nodePath) {
            return topAt(rootPath, {
                displayName: isStoredOutsidePages(rootPath) ?
                    folderTrail(rootPath) :
                    row.publicationRootNode?.displayName || basename(rootPath),
                nodeType: row.publicationRootNode?.primaryNodeType,
                index: row.publicationRootNodePathIndex
            });
        }

        // The item IS the root core reported. Outside the page tree that says nothing on its
        // own, so the folder holding it tops the branch instead.
        if (isStoredOutsidePages(row.nodePath)) {
            const folderPath = parentPath(row.nodePath);
            return topAt(folderPath, {
                displayName: folderTrail(folderPath),
                index: row.publicationRootNodePathIndex
            });
        }

        return undefined;
    };

    flat.filter(row => !parentOf.has(row.id)).forEach(row => {
        parentOf.set(row.id, nearestAncestor(row.nodePath, [...byPath.keys()]) || anchorFor(row));
    });

    // 3. A synthesized caller needs a home of its own, by the same rules: the nearest ancestor
    //    on screen, else a branch top for the folder it sits in. Branch tops already have their
    //    parent set, so this settles in one pass.
    [...structural.values()].filter(row => !parentOf.has(row.id)).forEach(row => {
        const ancestor = nearestAncestor(row.nodePath, [...byPath.keys()]);
        const folderPath = parentPath(row.nodePath);

        if (ancestor) {
            parentOf.set(row.id, ancestor);
        } else if (isStoredOutsidePages(row.nodePath) && folderPath !== row.nodePath) {
            parentOf.set(row.id, topAt(folderPath, {
                displayName: folderTrail(folderPath),
                index: row.publicationRootNodePathIndex
            }));
        } else {
            parentOf.set(row.id, undefined);
        }
    });

    // 4. Hang every row off its parent. Order within a parent follows the server's, which
    //    already sorts references before the node that needs them.
    const allRows = [...flat, ...structural.values()];
    const rowAt = new Map(allRows.map(row => [row.nodePath, row]));
    const rows = [];

    allRows.forEach(row => {
        const parent = rowAt.get(parentOf.get(row.id));

        if (!parent || parent === row) {
            row.isRootRow = true;
            rows.push(row);
            return;
        }

        parent.subRows.push(row);
    });

    allRows.forEach(row => {
        row.openable = row.subRows.length > 0;
        row.hasSubRows = row.openable;
    });

    rows.sort((a, b) => a.publicationRootNodePathIndex - b.publicationRootNodePathIndex);

    return {rows, flat};
};

/**
 * Every selectable id in a row's subtree, the row itself included. Toggling a parent acts on all
 * of them, so a branch goes in or out in one click while each child stays individually
 * selectable. Structural rows contribute nothing: they are not items and must never be
 * published.
 */
export const collectSelectableIds = row => {
    const ids = [];
    const walk = current => {
        if (current.publishable && !current.isSynthetic) {
            ids.push(current.id);
        }

        (current.subRows || []).forEach(walk);
    };

    walk(row);
    return ids;
};

/**
 * The ids a fresh dialog starts with: everything core considers publishable. References are in
 * there too — core publishes them either way, and the tree now says why each one is present.
 */
export const getDefaultSelection = flat => new Set(
    flat.filter(item => item.publishable).map(item => item.id)
);

/**
 * What the Publish button acts on, and what the footer counts.
 */
export const getPublishableSelection = (flat, selection) => flat.filter(
    item => selection.has(item.id) && item.publishable && item.allowedToPublishWithoutWorkflow
);
