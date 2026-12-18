import React from 'react';
import {mount} from 'enzyme';
import {act} from 'react-dom/test-utils';
import {useSidePanelContext} from '~/JContent/SidePanel';
import {HistoryActions} from './HistoryActions';
import {ContentHistory} from './ContentHistory';

jest.mock('~/JContent/SidePanel/SidePanelContext');
jest.mock('@apollo/client', () => ({
    useQuery: jest.fn(() => ({data: undefined, loading: false, error: undefined}))
}));
jest.mock('react-redux', () => ({useSelector: jest.fn(() => 'en')}));
jest.mock('./HistoryActions', () => ({HistoryActions: () => null}));
jest.mock('~/JContent/SidePanel/ContentHistory/HistoryList', () => ({HistoryList: () => null}));

describe('ContentHistory', () => {
    const nodeData = {path: '/sites/digitall/home', uuid: 'home-uuid'};
    let resizeFilterRow;
    let disconnect;

    beforeEach(() => {
        disconnect = jest.fn();
        globalThis.ResizeObserver = jest.fn(callback => ({
            observe: element => {
                if (element.dataset.selRole === 'history-action-filter') {
                    resizeFilterRow = width => {
                        Object.defineProperty(element, 'offsetWidth', {configurable: true, value: width});
                        act(() => callback());
                    };
                }
            },
            unobserve: jest.fn(),
            disconnect
        }));
        useSidePanelContext.mockReturnValue({nodeData, lang: 'fr', mode: 'pages', isJContent: true});
    });

    afterEach(() => {
        delete globalThis.ResizeObserver;
    });

    it('passes the context of the side panel to the history actions', () => {
        const actions = mount(<ContentHistory/>).find(HistoryActions);

        expect(actions.props()).toMatchObject({path: '/sites/digitall/home', nodeData, lang: 'fr', language: 'fr', mode: 'pages', isJContent: true});
    });

    it('shows the actions as icons when the filter row is narrower than 360 px', () => {
        const history = mount(<ContentHistory/>);
        const isNarrow = () => history.update().find(HistoryActions).prop('isNarrow');
        const isNarrowAt = width => {
            resizeFilterRow(width);
            return isNarrow();
        };

        // Before its first measure, the row has a width of 0
        expect(isNarrow()).toBe(false);
        expect(isNarrowAt(359)).toBe(true);
        expect(isNarrowAt(360)).toBe(false);
    });

    it('stops watching the filter row when it unmounts', () => {
        mount(<ContentHistory/>).unmount();

        expect(disconnect).toHaveBeenCalled();
    });
});
