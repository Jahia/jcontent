import React from 'react';
import {shallow} from 'enzyme';
import {DisplayActions} from '@jahia/ui-extender';
import {HistoryActions} from './HistoryActions';

jest.mock('@jahia/ui-extender', () => ({DisplayActions: () => null}));

describe('HistoryActions', () => {
    it('renders the actions of the History tab target, with the context of the side panel', () => {
        const actions = shallow(<HistoryActions isJContent isNarrow={false} path="/sites/digitall/home"/>).find(DisplayActions);

        expect(actions.prop('target')).toBe('sidePanelHistoryActions');
        expect(actions.prop('path')).toBe('/sites/digitall/home');
        expect(actions.prop('isJContent')).toBe(true);
    });

    it('remounts the actions with another renderer in a narrow row', () => {
        const actions = isNarrow => shallow(<HistoryActions isNarrow={isNarrow}/>).find(DisplayActions);

        expect(actions(true).prop('render')).not.toBe(actions(false).prop('render'));
        expect(actions(true).key()).not.toBe(actions(false).key());
    });
});
