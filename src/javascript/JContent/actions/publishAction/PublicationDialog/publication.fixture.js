/*
 * Fixture for `publication.infos`, shaped exactly like the contract in the plan.
 *
 * Used by both `publicationTree.spec.js` and the Apollo mock, so the two cannot drift.
 *
 * The `node` shape is not invented: it was captured from a real `NodeFields` response on
 * a running Jahia 8.2.3.0, so every field the fragment selects is present. If a field is
 * missing, Apollo writes an incomplete entry and `useQuery` reads back `undefined`.
 *
 * Three shapes here each stand for a real bug class:
 *  1. ROOT_PAGE group  — a normal root with children, one of them a reference pulled in
 *                        from OUTSIDE the root's subtree (/sites/digitall/files/...).
 *  2. ORPHAN group     — a root that is itself already PUBLISHED, so core drops it from
 *                        the list and no level-1 row exists. Must synthesize a header.
 *  3. a null nodeIdentifier — core clears it on items carried by a translation node.
 */

const ROOT_PAGE_UUID = 'aaaaaaaa-0000-0000-0000-000000000001';
const ORPHAN_ROOT_UUID = 'bbbbbbbb-0000-0000-0000-000000000002';

const ROOT_PAGE_PATH = '/sites/digitall/home/about-us';
const ORPHAN_ROOT_PATH = '/sites/digitall/home/our-company';

const SITE = {uuid: 'ba03a448-0000-0000-0000-00000000site', workspace: 'EDIT', path: '/sites/digitall'};

const value = v => (v === null ? null : {value: v});

const node = ({uuid, path, displayName, type, status, existsInLive, lastPublished, lastModified, referrers}) => ({
    name: path.split('/').pop(),
    displayName,
    createdBy: value('root'),
    created: value('2026-09-16T12:35:06.367Z'),
    primaryNodeType: {
        name: type,
        displayName: type.split(':')[1],
        icon: `/modules/assets/icons/${type.replace(':', '_')}`
    },
    mixinTypes: [],
    operationsSupport: {lock: true, markForDeletion: true, publication: true},
    aggregatedPublicationInfo: {publicationStatus: status, existsInLive},
    lockOwner: null,
    lastPublished: value(lastPublished),
    lastPublishedBy: lastPublished === null ? null : value('Robin Lovelace'),
    lastModifiedBy: value('Robin Lovelace'),
    lastModified: value(lastModified),
    deletedBy: null,
    deleted: null,
    wipStatus: null,
    wipLangs: null,
    boundComponent: null,
    ancestors: [],
    notSelectableForPreview: type === 'jnt:page',
    isFile: type === 'jnt:file',
    isPage: type === 'jnt:page',
    // Same test the registered Preview and Compare actions apply
    previewAvailable: type === 'jnt:page',
    jView: null,
    displayableNode: {uuid, workspace: 'EDIT', path, isFolder: false},
    pageAncestors: [],
    site: SITE,
    parent: {
        uuid: ROOT_PAGE_UUID,
        workspace: 'EDIT',
        path: path.slice(0, path.lastIndexOf('/')),
        name: path.slice(0, path.lastIndexOf('/')).split('/').pop()
    },
    uuid,
    workspace: 'EDIT',
    path,
    // Who points at this node. The dialog reads it to say which content item calls an image,
    // which is the only thing that explains why that image is in the publication at all.
    references: {
        nodes: (referrers || []).map(referrer => ({
            node: typeof referrer === 'string' ?
                {path: referrer, displayName: referrer.split('/').pop()} :
                referrer
        }))
    }
});

const item = ({
    uuid,
    path,
    title,
    type,
    status,
    rootUuid,
    rootPath,
    rootIndex,
    publishable = true,
    existsInLive = true,
    lastPublished = '2026-09-28T09:00:00.000Z',
    lastModified = '2026-10-04T16:20:00.000Z',
    translationNodeIdentifier = null,
    nonRootMarkedForDeletion = false,
    hasNode = true,
    referrers = []
}) => ({
    id: `en/${uuid}`,
    nodeIdentifier: uuid,
    nodePath: path,
    nodeTitle: title,
    nodeTypeName: type,
    node: hasNode ? node({uuid, path, displayName: title, type, status, existsInLive, lastPublished, lastModified, referrers}) : null,
    publicationStatus: status,
    locked: false,
    workInProgress: false,
    publishable,
    nonRootMarkedForDeletion,
    allowedToPublishWithoutWorkflow: true,
    language: 'en',
    translationNodeIdentifier,
    deletedTranslationNodeIdentifiers: [],
    publicationRootNodeIdentifier: rootUuid,
    publicationRootNode: {
        displayName: rootPath.split('/').pop(),
        primaryNodeType: {name: 'jnt:page', icon: '/modules/assets/icons/jnt_page'}
    },
    publicationRootNodePath: rootPath,
    publicationRootNodePathIndex: rootIndex,
    workflowGroup: 'en/sites/digitall/home',
    workflowDefinition: 'jBPM:1-step-publication',
    workflowTitle: 'Publication'
});

const inRootPage = overrides => item({
    rootUuid: ROOT_PAGE_UUID,
    rootPath: ROOT_PAGE_PATH,
    rootIndex: 0,
    ...overrides
});

export const publicationInfosFixture = [
    // 1. the root itself
    inRootPage({
        uuid: ROOT_PAGE_UUID,
        path: ROOT_PAGE_PATH,
        title: 'About us',
        type: 'jnt:page',
        status: 'MODIFIED',
        translationNodeIdentifier: 'aaaaaaaa-0000-0000-0000-00000000t001'
    }),
    // A media reference. Core hands it back as a publication root of its OWN (verified against
    // a real instance), so the tree has to re-parent it under the page being published.
    item({
        uuid: 'cccccccc-0000-0000-0000-000000000010',
        path: '/sites/digitall/files/images/pool.jpg',
        title: 'Luxury Estate with Infinity Pool',
        type: 'jnt:file',
        status: 'NOT_PUBLISHED',
        existsInLive: false,
        lastPublished: null,
        rootUuid: 'cccccccc-0000-0000-0000-000000000010',
        rootPath: '/sites/digitall/files/images/pool.jpg',
        rootIndex: 3,
        // Pointed at from inside the page being published, so it belongs with that page.
        referrers: [`${ROOT_PAGE_PATH}/our-story`]
    }),
    // Shared content, referenced by the page. Core makes it a publication root of its own,
    // so without folder grouping it would sit at top level with no hint of where it lives.
    item({
        uuid: 'dddddddd-0000-0000-0000-000000000030',
        path: '/sites/digitall/contents/realtors/theresa-webb',
        title: 'Theresa Webb',
        type: 'luxe:realtor',
        status: 'MODIFIED',
        rootUuid: 'dddddddd-0000-0000-0000-000000000030',
        rootPath: '/sites/digitall/contents/realtors/theresa-webb',
        rootIndex: 2
    }),
    inRootPage({
        uuid: 'aaaaaaaa-0000-0000-0000-000000000011',
        path: `${ROOT_PAGE_PATH}/header`,
        title: 'header',
        type: 'jnt:bigText',
        status: 'MARKED_FOR_DELETION',
        nonRootMarkedForDeletion: true,
        publishable: false
    }),
    // A conflicted row. Core calls it publishable - isPublishable() has no CONFLICT check - so
    // it arrives ticked unless the client refuses it, which is what the GWT screen did too.
    inRootPage({
        uuid: 'aaaaaaaa-0000-0000-0000-000000000014',
        path: `${ROOT_PAGE_PATH}/duplicate`,
        title: 'duplicate',
        type: 'jnt:bigText',
        status: 'CONFLICT'
    }),
    // Already flagged unpublishable by core, but with no reason the publisher can see.
    inRootPage({
        uuid: 'aaaaaaaa-0000-0000-0000-000000000015',
        path: `${ROOT_PAGE_PATH}/untranslated`,
        title: 'untranslated',
        type: 'jnt:bigText',
        status: 'MANDATORY_LANGUAGE_UNPUBLISHABLE',
        publishable: false
    }),
    inRootPage({
        uuid: 'aaaaaaaa-0000-0000-0000-000000000012',
        path: `${ROOT_PAGE_PATH}/our-story`,
        title: 'our story',
        type: 'jnt:bigText',
        status: 'MODIFIED'
    }),
    inRootPage({
        uuid: 'aaaaaaaa-0000-0000-0000-000000000013',
        path: `${ROOT_PAGE_PATH}/our-business`,
        title: 'our business',
        type: 'jnt:contentList',
        status: 'NOT_PUBLISHED',
        existsInLive: false,
        lastPublished: null
    }),

    inRootPage({
        uuid: 'aaaaaaaa-0000-0000-0000-000000000016',
        path: `${ROOT_PAGE_PATH}/old-offer`,
        title: 'old offer',
        type: 'jnt:page',
        status: 'MARKED_FOR_DELETION'
    }),

    // 2. second root, whose own node is absent from the list (already PUBLISHED)
    item({
        uuid: 'bbbbbbbb-0000-0000-0000-000000000020',
        path: `${ORPHAN_ROOT_PATH}/intro`,
        title: 'intro',
        type: 'jnt:bigText',
        status: 'MODIFIED',
        rootUuid: ORPHAN_ROOT_UUID,
        rootPath: ORPHAN_ROOT_PATH,
        rootIndex: 1
    }),

    // 4. Media nothing in the published page points at. It is reached through shared content
    // stored elsewhere, and core publishes it all the same - so it has to be shown, but as
    // its own thing rather than as something the page uses.
    item({
        uuid: 'cccccccc-0000-0000-0000-000000000040',
        path: '/sites/digitall/files/images/agency.webp',
        title: 'Agency East Coast',
        type: 'jnt:file',
        status: 'MODIFIED',
        rootUuid: 'cccccccc-0000-0000-0000-000000000040',
        rootPath: '/sites/digitall/files/images/agency.webp',
        rootIndex: 4,
        referrers: [{
            path: '/sites/digitall/contents/agencies/east-coast',
            displayName: 'Luxe East Coast',
            primaryNodeType: {name: 'luxe:agency', icon: '/modules/assets/icons/luxe_agency'}
        }]
    })
];

/**
 * 3. An item core stripped the identifier from. Kept out of the main fixture so the
 * common cases stay readable; the spec appends it where it is under test.
 */
export const itemWithoutNodeIdentifier = {
    ...publicationInfosFixture[4],
    id: 'en/null-identifier',
    nodeIdentifier: null,
    node: null,
    publishable: false
};

export const fixtureIds = {
    ROOT_PAGE_UUID,
    ORPHAN_ROOT_UUID,
    ROOT_PAGE_PATH,
    ORPHAN_ROOT_PATH
};
