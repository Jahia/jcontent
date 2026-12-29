import React from 'react';
import {shallow} from '@jahia/test-framework';
import {ContentSidePanel} from './ContentSidePanel';

let mockState;
jest.mock('react-redux', () => ({
    ...jest.requireActual('react-redux'),
    useSelector: selector => selector(mockState),
    shallowEqual: () => false
}));
jest.mock('~/JContent/SidePanel', () => ({SidePanel: () => null}));

const node = {uuid: 'uuid-1', path: '/sites/luxe/home/about-us', name: 'about-us'};
const stateWith = jcontent => ({
    language: 'en',
    jcontent: {mode: 'pages', previewIsFullScreen: false, selection: [], sidePanelSelection: null, ...jcontent}
});
const provider = wrapper => wrapper.find('JContentSidePanelContextProvider');

describe('ContentSidePanel', () => {
    describe('driven by the store', () => {
        it('renders nothing without a side-panel selection', () => {
            mockState = stateWith({});
            expect(provider(shallow(<ContentSidePanel node={node}/>))).toHaveLength(0);
        });

        it('renders the node with the store selection and close', () => {
            mockState = stateWith({sidePanelSelection: node.path, selection: ['/a']});
            const props = provider(shallow(<ContentSidePanel node={node}/>)).props();
            expect(props.sidePanelSelection).toBe(node);
            expect(props.selection).toEqual(['/a']);
            expect(props.onClose).toBeUndefined();
        });
    });

    describe('driven by its caller', () => {
        it('renders nothing without a node, whatever the store says', () => {
            mockState = stateWith({sidePanelSelection: node.path});
            expect(provider(shallow(<ContentSidePanel onClose={() => {}}/>))).toHaveLength(0);
        });

        it('opens on the node alone, ignoring ticked rows and full screen', () => {
            mockState = stateWith({selection: ['/a'], previewIsFullScreen: true});
            const onClose = jest.fn();
            const props = provider(shallow(<ContentSidePanel node={node} onClose={onClose}/>)).props();
            expect(props.sidePanelSelection).toBe(node);
            expect(props.selection).toEqual([]);
            expect(props.isFullScreen).toBe(false);
            expect(props.onClose).toBe(onClose);
        });
    });
});
