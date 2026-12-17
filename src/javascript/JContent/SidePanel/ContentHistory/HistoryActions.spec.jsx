import React from 'react';
import {mount, shallow} from 'enzyme';
import {Button, Tooltip} from '@jahia/moonstone';
import {DisplayActions} from '@jahia/ui-extender';
import {HistoryActions} from './HistoryActions';

jest.mock('@jahia/ui-extender', () => ({DisplayActions: () => null}));

const renderAction = (isNarrow, actionProps) => {
    const Renderer = shallow(<HistoryActions isNarrow={isNarrow}/>).find(DisplayActions).prop('render');
    return mount(<Renderer buttonLabel="label.viewVersions" {...actionProps}/>);
};

describe('HistoryActions', () => {
    it('passes its context to the actions of the History tab target', () => {
        const actions = shallow(<HistoryActions isJContent isNarrow={false} path="/sites/digitall/home"/>).find(DisplayActions);

        expect(actions.prop('target')).toBe('sidePanelHistoryActions');
        expect(actions.prop('path')).toBe('/sites/digitall/home');
        expect(actions.prop('isJContent')).toBe(true);
    });

    it('remounts the actions when the row changes between narrow and wide', () => {
        const actions = isNarrow => shallow(<HistoryActions isNarrow={isNarrow}/>).find(DisplayActions);

        expect(actions(true).key()).not.toBe(actions(false).key());
    });

    it('shows the label of an action in a wide row, with no tooltip', () => {
        const action = renderAction(false);

        expect(action.find(Button).prop('label')).toBe('translated_label.viewVersions');
        expect(action.find(Tooltip).exists()).toBe(false);
    });

    it('shows the reason that an action gives as a tooltip in a wide row', () => {
        const action = renderAction(false, {isDisabled: true, tooltipLabel: 'label.noVersion'});

        expect(action.find(Button).prop('label')).toBe('translated_label.viewVersions');
        expect(action.find(Tooltip).prop('label')).toBe('translated_label.noVersion');
    });

    it('shows the icon only in a narrow row, with the label as tooltip', () => {
        const action = renderAction(true);

        expect(action.find(Button).prop('label')).toBeNull();
        expect(action.find(Tooltip).prop('label')).toBe('translated_label.viewVersions');
    });

    it('shows the label before the reason in the tooltip of a narrow row', () => {
        const action = renderAction(true, {isDisabled: true, tooltipLabel: 'label.noVersion'});

        expect(action.find(Button).prop('label')).toBeNull();
        expect(action.find(Tooltip).prop('label')).toBe('translated_label.viewVersions: translated_label.noVersion');
    });
});
