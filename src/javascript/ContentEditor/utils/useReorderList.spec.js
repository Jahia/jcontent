import React from 'react';
import PropTypes from 'prop-types';
import {createRoot} from 'react-dom/client';
import {act} from 'react-dom/test-utils';
import {onListIndexReorder, useReorderList} from '~/ContentEditor/utils/useReorderList';

describe('onListIndexReorder', () => {
    const list = [
        'item1',
        'item2',
        'item3'
    ];

    it('should rearrange', () => {
        let result = onListIndexReorder(list, 0, 1);
        expect(result).toEqual(['item2', 'item1', 'item3']);
    });
});

describe('useReorderList', () => {
    let container;
    let root;
    let hook;

    const Probe = ({items, options}) => {
        hook = useReorderList(items, options);
        return null;
    };

    Probe.propTypes = {
        items: PropTypes.array.isRequired,
        options: PropTypes.oneOfType([PropTypes.func, PropTypes.object])
    };

    const render = (items, options) => act(() => {
        root.render(<Probe items={items} options={options}/>);
    });

    const shown = () => hook.reorderedItems.map(({item, index, id}) => ({item, index, id}));
    const ids = () => hook.reorderedItems.map(({id}) => id);

    beforeAll(() => {
        globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    });

    beforeEach(() => {
        container = document.createElement('div');
        root = createRoot(container);
    });

    afterEach(() => {
        act(() => root.unmount());
    });

    describe('with a key', () => {
        const byUuid = {getKey: item => item.uuid};
        const pick = (uuid, thumbnail) => ({uuid, thumbnail});

        it('should show a new thumbnail without changing the ids', () => {
            render([pick('a', 'a.png'), pick('b', 'b.png')], byUuid);
            const before = ids();

            render([pick('a', 'a.png'), pick('b', 'b2.png')], byUuid);

            expect(ids()).toEqual(before);
            expect(hook.reorderedItems.map(({item}) => item.thumbnail)).toEqual(['a.png', 'b2.png']);
        });

        it('should keep the drag order when equal items are rendered again', () => {
            render([pick('a'), pick('b'), pick('c')], byUuid);
            act(() => hook.handleReorder(0, 2));
            const dragged = shown();

            render([pick('a'), pick('b'), pick('c')], byUuid);

            expect(shown()).toEqual(dragged);
            expect(hook.reorderedItems.map(({item}) => item.uuid)).toEqual(['b', 'c', 'a']);
        });

        it('should show the latest contents in the drag order', () => {
            render([pick('a', 'a.png'), pick('b', 'b.png')], byUuid);
            act(() => hook.handleReorder(0, 1));

            render([pick('a', 'a2.png'), pick('b', 'b.png')], byUuid);

            expect(hook.reorderedItems.map(({item}) => item.thumbnail)).toEqual(['b.png', 'a2.png']);
            expect(hook.reorderedItems.map(({index}) => index)).toEqual([0, 1]);
        });

        it('should keep the id of each item when the order of the keys changes', () => {
            render([pick('a'), pick('b'), pick('c')], byUuid);
            const [idA, idB, idC] = ids();

            render([pick('c'), pick('a'), pick('d')], byUuid);

            expect(ids().slice(0, 2)).toEqual([idC, idA]);
            expect(ids()).not.toContain(idB);
            expect(new Set(ids()).size).toBe(3);
        });

        it('should give each duplicate key its own id', () => {
            render([pick('a'), pick('a')], byUuid);

            expect(new Set(ids()).size).toBe(2);
        });

        it('should accept an item that holds a circular structure', () => {
            const cyclic = {};
            cyclic.self = cyclic;

            expect(() => render([{uuid: 'a', thumbnail: cyclic}], byUuid)).not.toThrow();
            expect(hook.reorderedItems[0].item.thumbnail).toBe(cyclic);
        });

        it('should apply settle with the key', () => {
            const settle = jest.fn(previous => previous);
            render([pick('a'), pick('b')], {...byUuid, settle});

            act(() => hook.handleReorder(0, 1));

            expect(settle).toHaveBeenCalled();
            expect(hook.reorderedItems.map(({item}) => item.uuid)).toEqual(['a', 'b']);
        });

        it('should reset to the order of the items', () => {
            render([pick('a'), pick('b')], byUuid);
            act(() => hook.handleReorder(0, 1));

            act(() => hook.reset());

            expect(hook.reorderedItems.map(({item}) => item.uuid)).toEqual(['a', 'b']);
        });
    });

    describe('without a key', () => {
        it('should update the values by position and keep the ids when the length is the same', () => {
            render(['x', 'y']);
            const before = ids();

            render(['x', 'z']);

            expect(ids()).toEqual(before);
            expect(hook.reorderedItems.map(({item}) => item)).toEqual(['x', 'z']);
        });

        it('should keep the drag order when the same values are rendered again', () => {
            render(['x', 'y']);
            act(() => hook.handleReorder(0, 1));

            render(['x', 'y']);

            expect(hook.reorderedItems.map(({item}) => item)).toEqual(['y', 'x']);
        });

        it('should reset every id when the length changes', () => {
            render(['x', 'y']);
            const before = ids();

            render(['x', 'y', 'z']);

            expect(ids().filter(id => before.includes(id))).toEqual([]);
        });

        it('should still take settle as its second argument', () => {
            const settle = jest.fn(previous => previous);
            render(['x', 'y'], settle);

            act(() => hook.handleReorder(0, 1));

            expect(settle).toHaveBeenCalled();
            expect(hook.reorderedItems.map(({item}) => item)).toEqual(['x', 'y']);
        });
    });
});
