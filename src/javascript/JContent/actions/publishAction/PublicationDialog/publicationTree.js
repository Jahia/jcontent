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
    contentAncestors: [],
    displayableNode: null,
    previewAvailable: false,
    lockOwner: null,
    wipStatus: null,
    wipLangs: null,
    ancestors: [],
    lastPublished: null,
    lastPublishedBy: null,
    lastModified: null,
    lastModifiedBy: null
});

/*
 * Why core will not publish a row that is nevertheless in the list.
 *
 * Core drops most unpublishable items without a word: work in progress, locked rows and
 * MANDATORY_LANGUAGE_VALID (fine in this language, missing another mandatory one). The server
 * adds those back as held-back rows. Two more get through core's own filter:
 *
 *   - MANDATORY_LANGUAGE_UNPUBLISHABLE is re-admitted by an explicit OR branch in addItem,
 *     already flagged unpublishable.
 *   - CONFLICT passes isPublishable() outright, so core would happily attempt it. The GWT
 *     screen refused it on the client - its own isPublishable() adds `status != CONFLICT` where
 *     the server's does not - and so do we. Publishing a node whose name is already taken in
 *     live fails at job time with nothing said on screen.
 */
const MISSING_LANGUAGE_STATUSES = ['MANDATORY_LANGUAGE_UNPUBLISHABLE', 'MANDATORY_LANGUAGE_VALID'];

const BLOCKED_REASONS = [
    ['conflict', item => item.publicationStatus === 'CONFLICT'],
    // Core returns DELETED rows and then drops them from its own payload
    // (PublicationService filters them before building the job), so showing one as publishable
    // overstates the count and sends an id the server will ignore. Verified on a live instance:
    // removing a node in default and recreating it at the same path yields two rows, DELETED
    // for what is still in live and NOT_PUBLISHED for the new node.
    ['deleted', item => item.publicationStatus === 'DELETED'],
    ['mandatoryLanguage', item => MISSING_LANGUAGE_STATUSES.includes(item.publicationStatus)],
    ['locked', item => item.locked],
    ['workInProgress', item => item.workInProgress],
    ['markedForDeletion', item => item.nonRootMarkedForDeletion]
];

/**
 * The reason this row cannot go live, or null when it can.
 *
 * @param {object} item one publication info
 * @returns {string|null} a reason key, matching label.contentManager.publication.blocked.<key>
 */
export const blockedReasonOf = item => {
    const hit = BLOCKED_REASONS.find(([, matches]) => matches(item));
    return hit ? hit[0] : null;
};

/**
 * Blocks what sits under an item that is blocked and has never been in live: published on its
 * own, it would have no parent there. Under an item that is already in live nothing changes -
 * only that item's update is held back. A row keeps its own reason when it has one, because that
 * is the one the publisher can act on.
 *
 * This follows the content path, not the drawn tree: a reference hangs under the item calling it
 * but lives elsewhere, so it can go live without it.
 */
const blockUnderMissingParents = rows => {
    const missingPaths = rows
        .filter(row => row.blockedReason && row.aggregatedPublicationInfo.existsInLive === false)
        .map(row => row.nodePath);

    return rows.map(row => (
        !row.blockedReason && missingPaths.some(path => path !== row.nodePath && isInside(row.nodePath, path)) ?
            {...row, blockedReason: 'parentNotInLive', publishable: false} :
            row
    ));
};

/**
 * Flattens one item into a react-table row.
 *
 * Fallback first, node second, item last: the node wins where it has a value, but any field it
 * is missing still has a safe default, and the item's own `id`, `nodePath` and
 * `publicationStatus` win over both — the reused cells read `row.original.displayName`, not
 * `row.original.node.displayName`.
 */
const toRow = (item, isUnpublish) => ({
    ...nodeFallback({path: item.nodePath, displayName: item.nodeTitle, nodeType: {name: item.nodeTypeName}}),
    ...(item.node || {}),
    ...item,
    path: item.nodePath,
    displayName: item.node?.displayName || item.nodeTitle,
    // The status column renders node.aggregatedPublicationInfo, which is the NODE's own
    // aggregate - not the verdict this review reached for this item. They part company exactly
    // where it matters: a DELETED row has no node left in default at all, so the fallback
    // reported it as PUBLISHED and the cell drew nothing. The review's own status is the
    // authoritative one on this screen.
    aggregatedPublicationInfo: {
        ...(item.node?.aggregatedPublicationInfo || {existsInLive: true}),
        publicationStatus: item.publicationStatus
    },
    // An item is a real node, so its status is worth drawing. Only the structural rows this
    // file synthesizes keep publication: false, because they are not items.
    operationsSupport: {...(item.node?.operationsSupport || {}), publication: true},
    blockedReason: blockedReasonOf(item),
    // Publishing a node marked for deletion REMOVES it from live. It is the one row in the
    // list that takes something away, and nothing on it said so.
    isLeavingLive: item.publicationStatus === 'MARKED_FOR_DELETION',
    // Core says CONFLICT is publishable and it is not: the job would fail on a name already
    // taken in live. Narrowing here keeps it out of the selection, out of the count and out of
    // itemIds, which is the same place the GWT screen refused it.
    //
    // Unpublishing inverts the first half. isPublishable() rejects anything at or below
    // PUBLISHED, and every row of an unpublication review is PUBLISHED - the predicate is
    // about publishing and says nothing about taking a node down. Core has already kept only
    // the rows it would remove, so the row is actionable unless something blocks it.
    publishable: blockedReasonOf(item) === null && (isUnpublish || item.publishable),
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
    blockedReason: null,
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
 * The levels worth showing between a row and the top of its branch.
 *
 * Core gives a flat list, so without this an estate modified three levels down lands straight
 * under "contents / agencies" and the agency that owns it is nowhere - the publisher sees a
 * name with no idea which agency it belongs to.
 *
 * Lists are left out: a page's `main`, a `luxe:section` and the like are storage the editor
 * never named and never sees anywhere else in jContent. Everything else stays, because under
 * /contents every level IS editorial - an agency is not a container, it is a thing.
 *
 * A row with no anchor tops its own branch - the page being published, say - so nothing above
 * it is part of the publication: drawing its site and home page would show them as included.
 */
const levelsBetween = (row, anchorPath) => (anchorPath ? row.contentAncestors || [] : [])
    .filter(ancestor =>
        ancestor.path !== row.nodePath &&
        isInside(row.nodePath, ancestor.path) &&
        isInside(ancestor.path, anchorPath) &&
        ancestor.path !== anchorPath &&
        !ancestor.isList)
    .sort((a, b) => a.path.length - b.path.length);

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
export const buildPublicationTree = (items, requestedUuids, {isUnpublish = false} = {}) => {
    // Only the nodes the publisher actually acted on are locked into the publication. Core calls
    // every pulled-in reference a "publication root" of its own, so locking every parent would
    // wrongly freeze content the publisher never chose — a referenced realtor, say — and leave
    // them unable to drop it.
    const locked = new Set(requestedUuids || []);
    const flat = blockUnderMissingParents((items || []).map(item => toRow(item, isUnpublish))).map(row => ({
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
            nodeType: referrer.primaryNodeType,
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

    // 3. Fill in the levels between a row and the top of its branch, so the tree reads the
    //    way the content is actually organised. Done after every row has an anchor, because an
    //    ancestor that IS being published already anchors the row and must not be duplicated.
    [...flat].filter(row => !row.isReference).forEach(row => {
        const anchorPath = parentOf.get(row.id);
        let parent = anchorPath;

        levelsBetween(row, anchorPath).forEach(ancestor => {
            const level = ensureStructural({
                path: ancestor.path,
                displayName: ancestor.displayName || basename(ancestor.path),
                nodeType: ancestor.primaryNodeType,
                index: row.publicationRootNodePathIndex
            });

            if (!parentOf.has(level.id)) {
                parentOf.set(level.id, parent);
            }

            parent = level.nodePath;
        });

        parentOf.set(row.id, parent);
    });

    // 4. A synthesized caller needs a home of its own, by the same rules: the nearest ancestor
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

    // 5. A page-tree branch top stands in for a root core dropped - typically a page locked by a
    //    running workflow. Pages nest, so when several are dropped together their tops must nest
    //    too: each goes under the nearest row on screen that contains it. Out-of-page tops are
    //    folder trails, not levels, and stay at the top.
    const onScreenPaths = [...byPath.keys(), ...structural.keys()];
    [...structural.values()]
        .filter(row => parentOf.get(row.id) === undefined && !isStoredOutsidePages(row.nodePath))
        .forEach(row => {
            const ancestor = nearestAncestor(row.nodePath, onScreenPaths);
            if (ancestor) {
                parentOf.set(row.id, ancestor);
            }
        });

    // 6. Hang every row off its parent. Order within a parent follows the server's, which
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
 * Every row that has children, at any depth.
 *
 * The dialog opens with all of them expanded. A review that hides rows defeats its own
 * purpose - the footer would report an item that cannot be published, or one about to leave
 * live, with nothing on screen to point at.
 *
 * @param {Array} rows the nested rows
 * @returns {Array} ids of every row with children
 */
export const collectExpandableIds = rows => {
    const ids = [];
    const walk = row => {
        if ((row.subRows || []).length > 0) {
            ids.push(row.id);
            row.subRows.forEach(walk);
        }
    };

    (rows || []).forEach(walk);
    return ids;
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

/**
 * Whether a row is worth offering Preview / Compare on.
 *
 * Both actions open in a new tab and each re-checks its own conditions, so this only decides
 * whether to draw the menu button. It is answered from data the dialog already holds: a node
 * renders on its own (a page, a main resource) or it has a displayable ancestor to render in
 * its place. Nothing else can be previewed, so a three-dots button there would open empty.
 *
 * @param {object} row one table row
 * @returns {boolean} true when at least Preview applies
 */
export const hasRowActions = row => Boolean(
    row && !row.isSynthetic && (row.previewAvailable || row.displayableNode)
);

/**
 * Publishing a node marked for deletion REMOVES it from live. It is the one entry in the list
 * that takes something away, so it is counted apart rather than folded into "content items".
 */
const isRemoval = item => item.publicationStatus === 'MARKED_FOR_DELETION' ||
    item.publicationStatus === 'DELETED';

/**
 * The footer counts.
 *
 * Every selected item lands in exactly one of pages / contents / removals, so the three add up
 * to what the button will act on. The legacy screen could not say that: its summary iterated a
 * fixed list of six statuses, so a CONFLICT or LIVE_ONLY row sat in the grid contributing to no
 * line at all and the figures silently failed to reconcile with what was on screen.
 *
 * `blocked` is the rest - rows that are in the list but cannot go live - so the publisher can
 * see at a glance that the list is longer than the count, and why.
 *
 * @param {Array} flat every real item
 * @param {Set} selection the ids currently ticked
 * @returns {{pages: number, contents: number, removals: number, removalPages: number, blocked: number}} the counts
 */
export const summarise = (flat, selection, {isUnpublish = false} = {}) => {
    const selected = getPublishableSelection(flat, selection);
    // Unpublishing removes every row it acts on, so nothing is being added and the counts of
    // pages and content items would say the opposite of what is about to happen.
    const removals = isUnpublish ? selected : selected.filter(isRemoval);
    const published = isUnpublish ? [] : selected.filter(item => !isRemoval(item));

    return {
        pages: published.filter(item => item.isPage).length,
        contents: published.filter(item => !item.isPage).length,
        removals: removals.length,
        removalPages: removals.filter(item => item.isPage).length,
        blocked: flat.filter(item => item.blockedReason !== null).length
    };
};
