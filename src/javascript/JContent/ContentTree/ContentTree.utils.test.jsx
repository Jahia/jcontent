import {convertPathsToTree, findInTree, getParentPath, withAncestorIndexes} from './ContentTree.utils';

describe('getParentPath', () => {
    it('should return parent path', () => {
        expect(getParentPath('/sites/testsite/home')).toEqual('/sites/testsite');
        expect(getParentPath('/sites/testsite/home/about')).toEqual('/sites/testsite/home');
        expect(getParentPath('/sites/testsite')).toEqual('/sites');
        expect(getParentPath('/a/b/c/d')).toEqual('/a/b/c');
    });
});

describe('findInTree', () => {
    let tree = [{
        id: 'grandParent',
        children: [{
            id: 'parent1',
            children: []
        }, {
            id: 'parent2',
            children: []
        }, {
            id: 'parent3',
            children: [{
                id: 'child3.1',
                children: []
            }]
        }]
    }];

    expect(findInTree(tree, 'parent1')).toEqual({id: 'parent1', children: []});
    expect(findInTree(tree, 'grandParent')).toEqual(tree[0]);
    expect(findInTree(tree, 'parent2')).toEqual({id: 'parent2', children: []});
    expect(findInTree(tree, 'parent3')).toEqual({id: 'parent3', children: [{id: 'child3.1', children: []}]});
    expect(findInTree(tree, 'child3.1')).toEqual({id: 'child3.1', children: []});
});

describe('convertPathsToTree', () => {
    let entries = [{
        path: '/sites/testsite',
        node: {
            primaryNodeType: {
                name: 'jnt:vitrualSite'
            },
            displayName: 'Testsite'
        },
        hasChildren: true,
        virtualRow: {
            start: 0
        }
    }, {
        path: '/sites/testsite/home',
        node: {
            primaryNodeType: {
                name: 'jnt:page'
            },
            displayName: 'Home'
        },
        hasChildren: true,
        virtualRow: {
            start: 0
        }
    }, {
        path: '/sites/testsite/home/about',
        node: {
            primaryNodeType: {
                name: 'jnt:page'
            },
            displayName: 'About'
        },
        hasChildren: true,
        virtualRow: {
            start: 0
        }
    }, {
        path: '/sites/testsite/home/about/history',
        node: {
            primaryNodeType: {
                name: 'jnt:page'
            },
            displayName: 'History'
        },
        hasChildren: true,
        virtualRow: {
            start: 0
        }
    }];

    let tree = convertPathsToTree({treeEntries: entries});
    expect(tree.length).toEqual(1);
    expect(tree[0].id).toEqual('/sites/testsite');
    expect(tree[0].children[0].id).toEqual('/sites/testsite/home');
    expect(tree[0].children[0].children[0].id).toEqual('/sites/testsite/home/about');
    expect(tree[0].children[0].children[0].children[0].id).toEqual('/sites/testsite/home/about/history');
});

describe('withAncestorIndexes', () => {
    const entries = [
        '/sites/testsite/home',
        '/sites/testsite/home/about',
        '/sites/testsite/home/about/history',
        '/sites/testsite/home/about/history/1990',
        '/sites/testsite/home/about/team',
        '/sites/testsite/home/contact'
    ].map(path => ({path}));

    it('should prepend the ancestors of the first rendered row, in tree order', () => {
        expect(withAncestorIndexes([3, 4, 5], entries)).toEqual([0, 1, 2, 3, 4, 5]);
        expect(withAncestorIndexes([4, 5], entries)).toEqual([0, 1, 4, 5]);
    });

    it('should not change a range that starts on a top-level row', () => {
        expect(withAncestorIndexes([0, 1, 2], entries)).toEqual([0, 1, 2]);
    });

    it('should give every rendered row the same depth wherever the range starts', () => {
        const depthOf = range => {
            const tree = convertPathsToTree({
                treeEntries: withAncestorIndexes(range, entries).map(index => ({
                    ...entries[index],
                    node: {primaryNodeType: {name: 'jnt:page'}, displayName: entries[index].path},
                    virtualRow: {start: 0}
                }))
            });
            const depths = {};
            const walk = (nodes, depth) => nodes.forEach(node => {
                depths[node.id] = depth;
                walk(node.children, depth + 1);
            });
            walk(tree, 0);
            return depths;
        };

        const team = '/sites/testsite/home/about/team';
        expect(depthOf([2, 3, 4])[team]).toEqual(2);
        expect(depthOf([4, 5])[team]).toEqual(2);
    });

    it('should return the indexes unchanged when there is nothing to render', () => {
        expect(withAncestorIndexes([], entries)).toEqual([]);
        expect(withAncestorIndexes([0], [])).toEqual([0]);
    });
});
