import {
    buildPublicationTree,
    collectSelectableIds,
    getDefaultSelection,
    getPublishableSelection,
    isMedia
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
        expect(titles(page)).toEqual(['header', 'our story', 'our business']);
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

        // Derived, not hardcoded: the fixture grows as new shapes are covered.
        expect(selection.size).toBe(publicationInfosFixture.filter(i => i.publishable).length);
        expect(selection.has(`en/${ROOT_PAGE_UUID}`)).toBe(true);
        // 'header' is marked for deletion below the root, so core says unpublishable
        expect([...selection].some(id => id.includes('000000000011'))).toBe(false);
    });

    it('counts only items that are selected, publishable and bypassable', () => {
        const {flat} = buildPublicationTree(publicationInfosFixture);
        const all = getDefaultSelection(flat);

        expect(getPublishableSelection(flat, all))
            .toHaveLength(publicationInfosFixture.filter(i => i.publishable).length);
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
