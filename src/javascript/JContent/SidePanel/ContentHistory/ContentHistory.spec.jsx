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
        global.ResizeObserver = jest.fn(callback => ({
            observe: element => {
                if (element.dataset.selRole === 'history-action-filter') {
                    resizeFilterRow = width => act(() => callback([{contentRect: {width}}]));
                }
            },
            disconnect
        }));
        useSidePanelContext.mockReturnValue({nodeData, lang: 'fr', mode: 'pages', isJContent: true});
    });

    afterEach(() => {
        delete global.ResizeObserver;
    });

    it('passes the context of the side panel to the history actions', () => {
        const actions = mount(<ContentHistory/>).find(HistoryActions);

        expect(actions.prop('path')).toBe('/sites/digitall/home');
        expect(actions.prop('nodeData')).toBe(nodeData);
        expect(actions.prop('lang')).toBe('fr');
        expect(actions.prop('mode')).toBe('pages');
        expect(actions.prop('isJContent')).toBe(true);
    });

    it('shows the actions as icons when the filter row is narrower than 360 px', () => {
        const history = mount(<ContentHistory/>);
        const isNarrowAt = width => {
            resizeFilterRow(width);
            history.update();
            return history.find(HistoryActions).prop('isNarrow');
        };

        expect(isNarrowAt(359)).toBe(true);
        expect(isNarrowAt(360)).toBe(false);
    });

    it('stops watching the filter row when it unmounts', () => {
        mount(<ContentHistory/>).unmount();

        expect(disconnect).toHaveBeenCalled();
    });
});
