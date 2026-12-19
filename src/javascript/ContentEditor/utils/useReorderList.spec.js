import React from 'react';
import PropTypes from 'prop-types';
import {shallow} from '@jahia/test-framework';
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
    it('handles items containing React elements with circular _owner references', () => {
        const icon = React.createElement('span', {'data-testid': 'icon'}, 'icon');
        // Simulate React dev-mode circular _owner -> FiberNode -> stateNode -> _reactInternals
        const fiberNode = {};
        const fastFieldInstance = {_reactInternals: fiberNode};
        fiberNode.stateNode = fastFieldInstance;
        const elementWithCircularOwner = {...icon, _owner: fiberNode};

        let hookResult;
        const Probe = ({list}) => {
            hookResult = useReorderList(list);
            return null;
        };

        Probe.propTypes = {
            list: PropTypes.array.isRequired
        };

        const items = [{uuid: '1', name: 'agency-1', thumbnail: elementWithCircularOwner}];
        const cmp = shallow(React.createElement(Probe, {list: items}));

        expect(hookResult.reorderedItems).toHaveLength(1);
        expect(hookResult.reorderedItems[0].item.uuid).toBe('1');

        const updatedItems = [{uuid: '1', name: 'agency-1-renamed', thumbnail: elementWithCircularOwner}];
        cmp.setProps({list: updatedItems});
        expect(hookResult.reorderedItems[0].item.name).toBe('agency-1-renamed');
    });
});
