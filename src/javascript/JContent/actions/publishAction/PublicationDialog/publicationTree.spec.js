import {
    blockedReasonOf,
    buildPublicationTree,
    collectExpandableIds,
    collectSelectableIds,
    getDefaultSelection,
    getPublishableSelection,
    hasRowActions,
    isMedia,
    summarise
} from './publicationTree';
import {fixtureIds, itemWithoutNodeIdentifier, publicationInfosFixture} from './publication.fixture';

const {ROOT_PAGE_UUID, ORPHAN_ROOT_UUID, ORPHAN_ROOT_PATH, ROOT_PAGE_PATH} = fixtureIds;

const find = (rows, title) => {
    const walk = list => {
        for (const row of list) {
            if (row.nodeTitle === title || row.displayName === title) {
                return row;
            }

            const hit = walk(row.subRows || []);
            if (hit) {
                return hit;
            }
        }

        return undefined;
    };

    return walk(rows);
};

const titles = row => (row.subRows || []).map(r => r.nodeTitle);

describe('buildPublicationTree', () => {
    it('returns empty structures for no items', () => {
        expect(buildPublicationTree([])).toEqual({rows: [], flat: []});
        expect(buildPublicationTree(undefined)).toEqual({rows: [], flat: []});
    });

    it('keeps every item in flat, including unpublishable ones', () => {
        const {flat} = buildPublicationTree(publicationInfosFixture);
        expect(flat).toHaveLength(publicationInfosFixture.length);
    });

    it('nests an item under the nearest ancestor that is also being published', () => {
        const {rows} = buildPublicationTree(publicationInfosFixture, [ROOT_PAGE_UUID]);
        const page = find(rows, 'About us');

        expect(page.nodeIdentifier).toBe(ROOT_PAGE_UUID);
        expect(page.isRootRow).toBe(true);
        expect(titles(page))
            .toEqual(['header', 'duplicate', 'untranslated', 'our story', 'our business', 'old offer']);
    });

    it('skips containers nobody modified, so the tree reads in editor terms', () => {
        // The item lives under <page>/main/support, neither of which is in the publication.
        // Showing them would be storage detail the editor never sees anywhere else.
        const deep = {
            ...publicationInfosFixture[0],
            id: 'en/deep',
            nodeIdentifier: 'deep',
            nodePath: `${ROOT_PAGE_PATH}/main/support/texte-illustre`,
            nodeTitle: 'Texte illustre',
            nodeTypeName: 'jnt:bigText',
            node: null
        };

        const {rows} = buildPublicationTree([publicationInfosFixture[0], deep], [ROOT_PAGE_UUID]);

        expect(titles(rows[0])).toEqual(['Texte illustre']);
    });

    it('shows the levels between an item and its branch top', () => {
        // Real shape from the luxe site: agencies is the publication root, and a modified
        // estate sits two levels down. Landing it straight under "contents / agencies" leaves
        // the publisher a name with no idea which agency owns it.
        const agenciesUuid = 'cccccccc-0000-0000-0000-0000000000f0';
        const agenciesPath = '/sites/digitall/contents/agencies';
        const agencyPath = `${agenciesPath}/luxe-asia`;

        const {rows} = buildPublicationTree([{
            ...publicationInfosFixture[0],
            id: 'en/estate',
            nodeIdentifier: 'estate',
            nodePath: `${agencyPath}/bien-immobilier`,
            nodeTitle: 'bien-immobilier',
            nodeTypeName: 'luxe:estate',
            node: {
                contentAncestors: [
                    {path: '/sites/digitall', displayName: 'digitall', isList: false},
                    {path: '/sites/digitall/contents', displayName: 'contents', isList: false},
                    {path: agenciesPath, displayName: 'agencies', isList: false},
                    {path: agencyPath, displayName: 'Luxe Asia', isList: false, primaryNodeType: {name: 'luxe:agency'}}
                ]
            },
            publicationRootNodeIdentifier: agenciesUuid,
            publicationRootNodePath: agenciesPath,
            publicationRootNodePathIndex: 0
        }], [agenciesUuid]);

        const top = rows[0];
        const agency = top.subRows[0];

        expect(top.nodePath).toBe(agenciesPath);
        expect(agency.displayName).toBe('Luxe Asia');
        expect(agency.primaryNodeType.name).toBe('luxe:agency');
        expect(agency.isSynthetic).toBe(true);
        expect(titles(agency)).toEqual(['bien-immobilier']);
        // The levels ABOVE the branch top are not repeated: the top already says where it is
        expect(rows).toHaveLength(1);
    });

    it('leaves out the containers an editor never named', () => {
        // Home > main > life-style > texte-illustre: main and life-style are lists, storage
        // the editor sees nowhere else in jContent.
        const pagePath = '/sites/digitall/home';
        const {rows} = buildPublicationTree([{
            ...publicationInfosFixture[0],
            id: 'en/deep',
            nodeIdentifier: 'deep',
            nodePath: `${pagePath}/main/life-style/texte-illustre`,
            nodeTitle: 'Texte illustre',
            nodeTypeName: 'luxe:textIllustrated',
            node: {
                contentAncestors: [
                    {path: pagePath, displayName: 'Home', isList: false, primaryNodeType: {name: 'jnt:page'}},
                    {path: `${pagePath}/main`, displayName: 'main', isList: true},
                    {path: `${pagePath}/main/life-style`, displayName: 'life-style', isList: true}
                ]
            },
            publicationRootNodeIdentifier: 'page-uuid',
            publicationRootNodePath: pagePath,
            publicationRootNodePathIndex: 0
        }], ['page-uuid']);

        expect(rows[0].nodePath).toBe(pagePath);
        expect(titles(rows[0])).toEqual(['Texte illustre']);
    });

    it('nests a reference under the item that calls it', () => {
        // Core reports a referenced image as a publication root of its own and says nothing
        // about who pulled it in, so left alone it sits at top level explaining nothing.
        const {rows} = buildPublicationTree(publicationInfosFixture, [ROOT_PAGE_UUID]);
        const caller = find(rows, 'our story');

        expect(titles(caller)).toEqual(['Luxury Estate with Infinity Pool']);
        expect(caller.subRows[0].isReference).toBe(true);
        expect(rows.some(r => isMedia(r.nodePath))).toBe(false);
    });

    it('synthesizes the caller when it is not itself being published', () => {
        // The publisher asked for a page; this image is only here because an agency stored
        // elsewhere names it. Showing that agency is the whole explanation.
        const {rows} = buildPublicationTree(publicationInfosFixture, [ROOT_PAGE_UUID]);
        const caller = find(rows, 'Luxe East Coast');

        expect(caller.isSynthetic).toBe(true);
        expect(caller.publishable).toBe(false);
        expect(titles(caller)).toEqual(['Agency East Coast']);
        // And it hangs off the folder it lives in, not off the page being published
        expect(find(rows, 'contents / agencies').subRows).toContain(caller);
    });

    it('draws a synthesized caller with its own type, not as a folder', () => {
        // Every other structural row is given a node type; the caller was the one that was
        // not, so an agency pulled in because it calls an image was drawn as a directory
        // while the agencies beside it kept their own icon.
        const {rows} = buildPublicationTree(publicationInfosFixture, [ROOT_PAGE_UUID]);
        const caller = find(rows, 'Luxe East Coast');

        expect(caller.isSynthetic).toBe(true);
        expect(caller.primaryNodeType.name).toBe('luxe:agency');
        expect(caller.primaryNodeType.icon).toBe('/modules/assets/icons/luxe_agency');
    });

    it('nests a referenced item under its caller rather than in a folder of its own', () => {
        // Publishing the agencies folder surfaces realtors, because core chases references
        // transitively. A top-level "realtors" group beside the agencies the publisher asked
        // for reads as a second thing being published for no reason.
        const agenciesUuid = 'ffffffff-0000-0000-0000-0000000000a0';
        const agencyUuid = 'ffffffff-0000-0000-0000-0000000000a1';
        const realtorUuid = 'ffffffff-0000-0000-0000-0000000000a2';
        const agencyPath = '/sites/digitall/contents/agencies/east-coast';
        const base = publicationInfosFixture[0];

        const {rows} = buildPublicationTree([
            {
                ...base,
                id: `en/${agencyUuid}`,
                nodeIdentifier: agencyUuid,
                nodePath: agencyPath,
                nodeTitle: 'Luxe East Coast',
                nodeTypeName: 'luxe:agency',
                node: null,
                publicationRootNodeIdentifier: agenciesUuid,
                publicationRootNodePath: '/sites/digitall/contents/agencies',
                publicationRootNodePathIndex: 0
            },
            {
                ...base,
                id: `en/${realtorUuid}`,
                nodeIdentifier: realtorUuid,
                nodePath: '/sites/digitall/contents/realtors/theresa-webb',
                nodeTitle: 'Theresa Webb',
                nodeTypeName: 'luxe:realtor',
                node: {references: {nodes: [{node: {path: agencyPath, displayName: 'Luxe East Coast'}}]}},
                publicationRootNodeIdentifier: realtorUuid,
                publicationRootNodePath: '/sites/digitall/contents/realtors/theresa-webb',
                publicationRootNodePathIndex: 1
            }
        ], [agenciesUuid]);

        expect(rows).toHaveLength(1);
        expect(rows[0].displayName).toBe('contents / agencies');
        expect(titles(rows[0])).toEqual(['Luxe East Coast']);
        expect(titles(rows[0].subRows[0])).toEqual(['Theresa Webb']);
        expect(rows[0].subRows[0].subRows[0].isReference).toBe(true);
    });

    it('breaks a reference loop rather than nesting a row inside itself', () => {
        // An agency naming its realtor and the realtor naming its agency is ordinary content.
        // Following both would make a row its own ancestor, which renders until the stack goes.
        const leftPath = '/sites/digitall/contents/agencies/east-coast';
        const rightPath = '/sites/digitall/contents/realtors/theresa-webb';
        const base = publicationInfosFixture[0];
        const pair = ({uuid, path, title, otherPath, index}) => ({
            ...base,
            id: `en/${uuid}`,
            nodeIdentifier: uuid,
            nodePath: path,
            nodeTitle: title,
            nodeTypeName: 'luxe:agency',
            node: {references: {nodes: [{node: {path: otherPath, displayName: 'other'}}]}},
            publicationRootNodeIdentifier: uuid,
            publicationRootNodePath: path,
            publicationRootNodePathIndex: index
        });

        const {rows} = buildPublicationTree([
            pair({uuid: 'loop-a', path: leftPath, title: 'Luxe East Coast', otherPath: rightPath, index: 0}),
            pair({uuid: 'loop-b', path: rightPath, title: 'Theresa Webb', otherPath: leftPath, index: 1})
        ], []);

        const depth = row => 1 + Math.max(0, ...(row.subRows || []).map(depth));
        expect(Math.max(...rows.map(depth))).toBeLessThanOrEqual(3);
        expect(rows.length).toBeGreaterThan(0);
    });

    it('tops a branch of shared content with the folder holding it', () => {
        // Nothing points at this realtor, so there is no caller to nest it under. The editor
        // should still be able to see where it actually lives.
        const {rows} = buildPublicationTree(publicationInfosFixture);
        const folder = find(rows, 'contents / realtors');

        expect(folder.nodePath).toBe('/sites/digitall/contents/realtors');
        expect(titles(folder)).toEqual(['Theresa Webb']);
    });

    it('keeps a structural row out of the published payload: it is not an item', () => {
        const {rows, flat} = buildPublicationTree(publicationInfosFixture);
        const folder = find(rows, 'contents / realtors');

        expect(folder.publishable).toBe(false);
        expect(flat.map(i => i.id)).not.toContain(folder.id);
        expect(collectSelectableIds(folder)).not.toContain(folder.id);
    });

    it('names a synthesized header after the publication root, never after workflowTitle', () => {
        // WorkflowTitle labels where the workflow rule applies, so it is identical on every
        // row of a publication. Using it produced several identical headers naming a node
        // the publisher never asked to publish.
        const {rows} = buildPublicationTree(publicationInfosFixture, [ROOT_PAGE_UUID]);
        const orphan = rows.find(r => r.nodePath === ORPHAN_ROOT_PATH);

        expect(orphan.isSynthetic).toBe(true);
        expect(orphan.displayName).toBe('our-company');
        expect(orphan.displayName).not.toBe('Publication');
    });

    it('synthesizes a branch top when the root itself was dropped from the list', () => {
        // AddItem drops a root that is already PUBLISHED even when its descendants changed,
        // so its items would otherwise have nothing to hang off.
        const {rows, flat} = buildPublicationTree(publicationInfosFixture, [ROOT_PAGE_UUID]);
        const orphan = rows.find(r => r.nodePath === ORPHAN_ROOT_PATH);

        expect(flat.some(i => i.nodePath === ORPHAN_ROOT_PATH)).toBe(false);
        expect(orphan.publicationRootNodePath).toBe(ORPHAN_ROOT_PATH);
        expect(titles(orphan)).toEqual(['intro']);
    });

    it('nests synthesized page tops when a page and its sub-pages were all dropped', () => {
        // A running workflow locks the page and every sub-page, so core drops them all and only
        // their content remains. Each sub-page top must still sit under its parent page's top.
        const item = (path, root, index) => ({
            id: path, nodeIdentifier: path, nodePath: path, nodeTitle: path.split('/').pop(),
            publicationStatus: 'NOT_PUBLISHED', publishable: true,
            publicationRootNodePath: root, publicationRootNodePathIndex: index
        });
        const {rows} = buildPublicationTree([
            item('/sites/s/home/parent/main', '/sites/s/home/parent', 0),
            item('/sites/s/home/parent/a/main', '/sites/s/home/parent/a', 1),
            item('/sites/s/home/parent/b/main', '/sites/s/home/parent/b', 2)
        ], []);

        expect(rows.map(r => r.nodePath)).toEqual(['/sites/s/home/parent']);
        expect(rows[0].subRows.map(r => r.nodePath))
            .toEqual(['/sites/s/home/parent/main', '/sites/s/home/parent/a', '/sites/s/home/parent/b']);
    });

    it('draws nothing above the page being published', () => {
        // The site and its home page are ancestors, not part of the publication.
        const page = {
            id: 'p', nodeIdentifier: 'p', nodePath: '/sites/s/home/page', nodeTitle: 'page',
            publicationStatus: 'NOT_PUBLISHED', publishable: true,
            publicationRootNodePath: '/sites/s/home/page', publicationRootNodePathIndex: 0,
            node: {contentAncestors: [
                {path: '/sites/s', displayName: 'Site', isList: false},
                {path: '/sites/s/home', displayName: 'Home', isList: false}
            ]}
        };
        const {rows} = buildPublicationTree([page], ['p']);

        expect(rows.map(r => r.nodePath)).toEqual(['/sites/s/home/page']);
    });

    it('marks rows expandable only when they have children', () => {
        const {rows} = buildPublicationTree(publicationInfosFixture, [ROOT_PAGE_UUID]);
        const leaf = find(rows, 'our business');

        expect(rows.every(r => r.openable === (r.subRows.length > 0))).toBe(true);
        expect(leaf.openable).toBe(false);
        expect(leaf.hasSubRows).toBe(false);
    });

    it('never treats a null nodeIdentifier as a branch top', () => {
        const items = [...publicationInfosFixture, itemWithoutNodeIdentifier];
        const {rows, flat} = buildPublicationTree(items, [ROOT_PAGE_UUID]);

        expect(flat.some(i => i.nodeIdentifier === null)).toBe(true);
        expect(rows.some(r => r.id === itemWithoutNodeIdentifier.id)).toBe(false);
    });

    it('lets the item win over its node when flattening', () => {
        const {flat} = buildPublicationTree(publicationInfosFixture);
        const row = flat.find(i => i.nodeIdentifier === ROOT_PAGE_UUID);

        expect(row.path).toBe(row.nodePath);
        expect(row.publicationStatus).toBe('MODIFIED');
        expect(row.displayName).toBe('About us');
    });

    it('falls back to nodeTitle for displayName when the node is absent', () => {
        const {flat} = buildPublicationTree([{...publicationInfosFixture[0], node: null}]);
        expect(flat[0].displayName).toBe('About us');
    });
});

describe('selection helpers', () => {
    it('selects every publishable item by default', () => {
        const {flat} = buildPublicationTree(publicationInfosFixture);
        const selection = getDefaultSelection(flat);

        // Derived from the rows, not from the raw fixture: the tree narrows what core calls
        // publishable, so counting the server's verdict would hide exactly that.
        expect(selection.size).toBe(flat.filter(i => i.publishable).length);
        expect(selection.has(`en/${ROOT_PAGE_UUID}`)).toBe(true);
        // 'header' is marked for deletion below the root, so core says unpublishable
        expect([...selection].some(id => id.includes('000000000011'))).toBe(false);
    });

    it('counts only items that are selected, publishable and bypassable', () => {
        const {flat} = buildPublicationTree(publicationInfosFixture);
        const all = getDefaultSelection(flat);

        expect(getPublishableSelection(flat, all)).toHaveLength(flat.filter(i => i.publishable).length);
        expect(getPublishableSelection(flat, new Set())).toHaveLength(0);

        // Selecting only an unpublishable row yields nothing to publish
        const onlyDeleted = new Set(flat.filter(i => !i.publishable).map(i => i.id));
        expect(getPublishableSelection(flat, onlyDeleted)).toHaveLength(0);
    });

    it('ignores a selected item the user may not publish without workflow', () => {
        const {flat} = buildPublicationTree(publicationInfosFixture);
        const guarded = flat.map(i => ({...i, allowedToPublishWithoutWorkflow: false}));
        expect(getPublishableSelection(guarded, getDefaultSelection(guarded))).toHaveLength(0);
    });
});

describe('why a row cannot be published', () => {
    it('refuses a conflicted row, which core would have attempted', () => {
        // IsPublishable() has no CONFLICT check, so core hands it over as publishable. The
        // publish job then fails on a name already taken in live, with nothing said on screen.
        const conflicted = publicationInfosFixture.find(i => i.publicationStatus === 'CONFLICT');
        expect(conflicted.publishable).toBe(true);

        const {flat} = buildPublicationTree(publicationInfosFixture, [ROOT_PAGE_UUID]);
        const row = flat.find(i => i.id === conflicted.id);

        expect(row.publishable).toBe(false);
        expect(row.blockedReason).toBe('conflict');
        expect(getDefaultSelection(flat).has(row.id)).toBe(false);
    });

    it('says why a row core already refused cannot go live', () => {
        const {flat} = buildPublicationTree(publicationInfosFixture, [ROOT_PAGE_UUID]);
        const row = flat.find(i => i.publicationStatus === 'MANDATORY_LANGUAGE_UNPUBLISHABLE');

        expect(row.publishable).toBe(false);
        expect(row.blockedReason).toBe('mandatoryLanguage');
    });

    it('refuses a DELETED row, which the server drops from its own payload', () => {
        // Seen on a live instance: removing a node in default and recreating it at the same
        // path yields two rows, DELETED for what is still in live and NOT_PUBLISHED for the
        // new node. Core hands DELETED over as publishable, then filters it out when it builds
        // the job - so ticking it overstates the count and sends an id that goes nowhere.
        const {flat} = buildPublicationTree([
            {...publicationInfosFixture[0], id: 'en/gone', nodeIdentifier: 'gone', publicationStatus: 'DELETED'}
        ]);

        expect(flat[0].publishable).toBe(false);
        expect(flat[0].blockedReason).toBe('deleted');
        expect(getDefaultSelection(flat).has('en/gone')).toBe(false);
    });

    it('reads the reason off the item flags when the status does not say it', () => {
        const base = publicationInfosFixture[0];

        expect(blockedReasonOf({...base, locked: true})).toBe('locked');
        expect(blockedReasonOf({...base, publicationStatus: 'MANDATORY_LANGUAGE_VALID'})).toBe('mandatoryLanguage');
        expect(blockedReasonOf({...base, workInProgress: true})).toBe('workInProgress');
        expect(blockedReasonOf({...base, nonRootMarkedForDeletion: true})).toBe('markedForDeletion');
        expect(blockedReasonOf(base)).toBeNull();
    });

    it('draws work in progress core held back as blocked, under its page', () => {
        // Core drops work in progress before it reaches us; the server adds it back flagged,
        // rooted at the page it belongs to, so the publisher sees what is being held back.
        const page = '/sites/s/home/page';
        const row = (path, extra) => ({
            id: `en/${path}`, nodeIdentifier: path, nodePath: path, nodeTitle: path.split('/').pop(),
            publicationStatus: 'NOT_PUBLISHED', publishable: true, allowedToPublishWithoutWorkflow: true,
            publicationRootNodePath: page, publicationRootNodePathIndex: 0, ...extra
        });
        const {rows, flat} = buildPublicationTree([
            row(page),
            row(`${page}/main/text`),
            row(`${page}/main/draft`, {workInProgress: true, publishable: false, allowedToPublishWithoutWorkflow: false})
        ], [page]);
        const draft = find(rows, 'draft');

        expect(rows.map(r => r.nodePath)).toEqual([page]);
        expect(titles(rows[0])).toEqual(['text', 'draft']);
        expect(draft.blockedReason).toBe('workInProgress');
        expect(draft.publishable).toBe(false);
        expect(getDefaultSelection(flat).has(draft.id)).toBe(false);
        expect(summarise(flat, getDefaultSelection(flat)).blocked).toBe(1);
    });

    describe('under a blocked parent', () => {
        const parent = '/sites/s/home/page';
        const row = (path, existsInLive, extra) => ({
            id: `en/${path}`, nodeIdentifier: path, nodePath: path, nodeTitle: path.split('/').pop(),
            publicationStatus: 'NOT_PUBLISHED', publishable: true, allowedToPublishWithoutWorkflow: true,
            publicationRootNodePath: parent, publicationRootNodePathIndex: 0,
            node: {aggregatedPublicationInfo: {publicationStatus: 'NOT_PUBLISHED', existsInLive}}, ...extra
        });
        const blockedParent = existsInLive => row(parent, existsInLive, {publicationStatus: 'MANDATORY_LANGUAGE_VALID', publishable: false});
        const reasons = items => Object.fromEntries(buildPublicationTree(items, []).flat.map(r => [r.nodeTitle, r.blockedReason]));

        it('blocks every level when the parent was never published', () => {
            const items = [blockedParent(false), row(`${parent}/main`, false), row(`${parent}/main/text`, false)];
            const {flat} = buildPublicationTree(items, []);

            expect(reasons(items)).toEqual({page: 'mandatoryLanguage', main: 'parentNotInLive', text: 'parentNotInLive'});
            expect(getDefaultSelection(flat).size).toBe(0);
            expect(getPublishableSelection(flat, new Set(flat.map(r => r.id)))).toEqual([]);
        });

        it('leaves them selectable when the parent is already in live', () => {
            const items = [blockedParent(true), row(`${parent}/main/text`, false)];

            expect(reasons(items)).toEqual({page: 'mandatoryLanguage', text: null});
        });

        it('leaves them selectable when the parent is new but publishable', () => {
            const items = [row(parent, false), row(`${parent}/main/text`, false)];

            expect(reasons(items)).toEqual({page: null, text: null});
        });

        it('keeps the own reason of a child', () => {
            const items = [blockedParent(false), row(`${parent}/draft`, false, {workInProgress: true, publishable: false})];

            expect(reasons(items).draft).toBe('workInProgress');
        });

        it('spares siblings and content stored elsewhere', () => {
            const items = [blockedParent(false), row(`${parent}-2`, false), row('/sites/s/contents/shared', false)];

            expect(reasons(items)).toEqual({page: 'mandatoryLanguage', 'page-2': null, shared: null});
        });
    });

    it('leaves a publishable row with no reason to show', () => {
        const {flat} = buildPublicationTree(publicationInfosFixture, [ROOT_PAGE_UUID]);
        flat.filter(i => i.publishable).forEach(i => expect(i.blockedReason).toBeNull());
    });
});

describe('which rows offer Preview and Compare', () => {
    it('offers them on a node that renders on its own', () => {
        const {flat} = buildPublicationTree(publicationInfosFixture, [ROOT_PAGE_UUID]);
        expect(hasRowActions(flat.find(i => i.nodeIdentifier === ROOT_PAGE_UUID))).toBe(true);
    });

    it('offers them on a node with a displayable ancestor to render in its place', () => {
        const {flat} = buildPublicationTree([{
            ...publicationInfosFixture[0],
            node: {previewAvailable: false, displayableNode: {path: '/sites/digitall/home'}}
        }]);
        expect(hasRowActions(flat[0])).toBe(true);
    });

    it('offers nothing on a node that cannot be rendered at all', () => {
        const {flat} = buildPublicationTree([{...publicationInfosFixture[0], node: null}]);
        expect(hasRowActions(flat[0])).toBe(false);
    });

    it('offers nothing on a structural row, which is not an item', () => {
        const {rows} = buildPublicationTree(publicationInfosFixture, [ROOT_PAGE_UUID]);
        expect(hasRowActions(rows.find(r => r.isSynthetic))).toBe(false);
    });
});

describe('what the publisher can actually see', () => {
    it('expands every level, not just the roots', () => {
        // The footer counts rows the publisher has to be able to find. Nesting by caller and
        // by content level puts them several levels down, where only the roots were opened.
        const {rows} = buildPublicationTree(publicationInfosFixture, [ROOT_PAGE_UUID]);
        const open = collectExpandableIds(rows);

        const deepest = find(rows, 'our story');
        expect(deepest.subRows.length).toBeGreaterThan(0);
        expect(open).toContain(deepest.id);
        expect(open).toContain(rows[0].id);
    });

    it('offers nothing to expand on a leaf', () => {
        const {rows} = buildPublicationTree(publicationInfosFixture, [ROOT_PAGE_UUID]);
        expect(collectExpandableIds(rows)).not.toContain(find(rows, 'our business').id);
        expect(collectExpandableIds([])).toEqual([]);
    });

    it('draws the status this review reached, not the node own aggregate', () => {
        // A DELETED row has no node left in default, so the fallback called it PUBLISHED and
        // the status cell drew nothing at all - the one row the publisher most needed to see.
        const {flat} = buildPublicationTree([
            {...publicationInfosFixture[0], id: 'en/gone', nodeIdentifier: 'gone', node: null, publicationStatus: 'DELETED'},
            {...publicationInfosFixture[0], id: 'en/going', nodeIdentifier: 'going', publicationStatus: 'MARKED_FOR_DELETION'}
        ]);

        expect(flat[0].aggregatedPublicationInfo.publicationStatus).toBe('DELETED');
        expect(flat[0].operationsSupport.publication).toBe(true);
        expect(flat[1].aggregatedPublicationInfo.publicationStatus).toBe('MARKED_FOR_DELETION');
    });

    it('flags the row that is leaving live, which is the one that takes something away', () => {
        const {flat} = buildPublicationTree([
            {...publicationInfosFixture[0], id: 'en/going', nodeIdentifier: 'going', publicationStatus: 'MARKED_FOR_DELETION'},
            {...publicationInfosFixture[0], id: 'en/gone', nodeIdentifier: 'gone', node: null, publicationStatus: 'DELETED'},
            {...publicationInfosFixture[0], id: 'en/staying', nodeIdentifier: 'staying', publicationStatus: 'MODIFIED'}
        ]);

        // Marked for deletion: this publication removes it, so it is actionable and flagged
        expect(flat[0].isLeavingLive).toBe(true);
        expect(flat[0].publishable).toBe(true);
        // Already deleted: nothing to publish, so it is blocked rather than flagged
        expect(flat[1].isLeavingLive).toBe(false);
        expect(flat[1].blockedReason).toBe('deleted');
        expect(flat[2].isLeavingLive).toBe(false);
    });

    it('still draws nothing on a structural row, which is not an item', () => {
        const {rows} = buildPublicationTree(publicationInfosFixture, [ROOT_PAGE_UUID]);
        expect(rows.find(r => r.isSynthetic).operationsSupport.publication).toBe(false);
    });
});

describe('the footer counts', () => {
    const summaryOf = () => {
        const {flat} = buildPublicationTree(publicationInfosFixture, [ROOT_PAGE_UUID]);
        return {summary: summarise(flat, getDefaultSelection(flat)), flat};
    };

    it('counts what leaves live apart from what arrives', () => {
        // Publishing a node marked for deletion removes it. Folding that into "content items"
        // would report a removal as something being added.
        const {summary} = summaryOf();

        expect(summary.removals).toBe(1);
        expect(summary.removalPages).toBe(1);
    });

    it('adds up to what the button will act on', () => {
        // The legacy summary iterated a fixed list of six statuses, so a CONFLICT or LIVE_ONLY
        // row contributed to no line and the figures never reconciled with the grid.
        const {summary, flat} = summaryOf();
        const acted = getPublishableSelection(flat, getDefaultSelection(flat)).length;

        expect(summary.pages + summary.contents + summary.removals).toBe(acted);
    });

    it('counts the rows that are on screen but cannot go live', () => {
        const {summary, flat} = summaryOf();

        expect(summary.blocked).toBe(flat.filter(i => i.blockedReason !== null).length);
        expect(summary.blocked).toBeGreaterThan(0);
    });

    it('reports nothing to remove when nothing is selected', () => {
        const {flat} = buildPublicationTree(publicationInfosFixture, [ROOT_PAGE_UUID]);
        const summary = summarise(flat, new Set());

        expect(summary).toMatchObject({pages: 0, contents: 0, removals: 0, removalPages: 0});
    });
});

describe('unpublishing', () => {
    // Core keeps only PUBLISHED rows in an unpublication review, and isPublishable() rejects
    // anything at or below PUBLISHED - so every row arrives with publishable: false. Reading
    // that flag as "cannot act on it" would leave the whole dialog dead.
    const liveRows = [
        {...publicationInfosFixture[0], publicationStatus: 'PUBLISHED', publishable: false},
        {
            ...publicationInfosFixture[0],
            id: 'en/locked-row',
            nodeIdentifier: 'locked-row',
            nodePath: '/sites/digitall/home/about-us/locked',
            nodeTitle: 'locked',
            publicationStatus: 'PUBLISHED',
            publishable: false,
            locked: true
        }
    ];

    it('acts on rows core reports as unpublishable, because that flag is about publishing', () => {
        const {flat} = buildPublicationTree(liveRows, [], {isUnpublish: true});
        expect(flat[0].publishable).toBe(true);
        expect(getDefaultSelection(flat).has(flat[0].id)).toBe(true);
    });

    it('still refuses a row something blocks', () => {
        const {flat} = buildPublicationTree(liveRows, [], {isUnpublish: true});
        const locked = flat.find(i => i.nodeIdentifier === 'locked-row');

        expect(locked.publishable).toBe(false);
        expect(locked.blockedReason).toBe('locked');
    });

    it('leaves publishing untouched: there, core has the last word', () => {
        const {flat} = buildPublicationTree(liveRows, []);
        expect(flat.every(i => i.publishable === false)).toBe(true);
    });

    it('counts everything it acts on as leaving live', () => {
        // Nothing is being added, so reporting pages and content items would say the opposite
        // of what is about to happen.
        const {flat} = buildPublicationTree(liveRows, [], {isUnpublish: true});
        const summary = summarise(flat, getDefaultSelection(flat), {isUnpublish: true});

        expect(summary.pages).toBe(0);
        expect(summary.contents).toBe(0);
        expect(summary.removals).toBe(1);
    });
});

describe('what the publisher may deselect', () => {
    it('locks only the nodes actually acted on, not every publication root', () => {
        // Core calls each pulled-in reference a publication root of its own. Locking every
        // parent froze referenced content the publisher never chose.
        const {flat} = buildPublicationTree(publicationInfosFixture, [ROOT_PAGE_UUID]);
        const locked = flat.filter(item => item.isLockedRow);

        expect(locked).toHaveLength(1);
        expect(locked[0].nodeIdentifier).toBe(ROOT_PAGE_UUID);

        flat.filter(item => item.nodeIdentifier !== ROOT_PAGE_UUID)
            .forEach(item => expect(item.isLockedRow).toBe(false));
    });

    it('locks nothing when the acted-on node is not among the rows', () => {
        const {flat} = buildPublicationTree(publicationInfosFixture, ['some-other-uuid']);
        expect(flat.filter(item => item.isLockedRow)).toHaveLength(0);
    });
});

describe('collectSelectableIds', () => {
    it('returns a row and its publishable descendants, so a parent carries its subtree', () => {
        const {rows} = buildPublicationTree(publicationInfosFixture, []);
        const page = find(rows, 'About us');
        const ids = collectSelectableIds(page);

        expect(ids).toContain(page.id);
        expect(ids).toContain(find(rows, 'our story').id);
    });

    it('leaves unpublishable rows out, so they can never be sent', () => {
        const {rows} = buildPublicationTree(publicationInfosFixture, []);
        const page = find(rows, 'About us');
        const marked = find(rows, 'header');

        expect(marked.publishable).toBe(false);
        expect(collectSelectableIds(page)).not.toContain(marked.id);
    });

    it('never offers a structural row, which is not an item', () => {
        const {rows} = buildPublicationTree(publicationInfosFixture, []);
        const orphan = rows.find(r => r.nodePath === ORPHAN_ROOT_PATH);

        expect(collectSelectableIds(orphan)).not.toContain(orphan.id);
        expect(collectSelectableIds(orphan)).toContain(find(rows, 'intro').id);
    });
});

describe('row icons', () => {
    it('draws a synthesized header with the root own type, not a folder', () => {
        const {rows} = buildPublicationTree(publicationInfosFixture, [ROOT_PAGE_UUID]);
        const orphan = rows.find(r => r.nodePath === ORPHAN_ROOT_PATH);

        expect(orphan.primaryNodeType.name).toBe('jnt:page');
        expect(orphan.publicationRootNodeIdentifier).toBeUndefined();
        expect(ORPHAN_ROOT_UUID).toBeDefined();
    });

    it('keeps an item own type when its node could not be read', () => {
        const {flat} = buildPublicationTree([{...publicationInfosFixture[0], node: null}]);
        expect(flat[0].primaryNodeType.name).toBe('jnt:page');
    });

    it('falls back to a content folder when nothing says otherwise', () => {
        const {flat} = buildPublicationTree([
            {...publicationInfosFixture[0], node: null, nodeTypeName: null}
        ]);
        expect(flat[0].primaryNodeType.icon).toBe('/modules/assets/icons/jnt_contentFolder');
    });
});
