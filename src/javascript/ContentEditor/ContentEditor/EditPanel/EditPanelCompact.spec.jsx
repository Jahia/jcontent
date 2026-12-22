import React from 'react';
import PropTypes from 'prop-types';
import {mount} from 'enzyme';
import {registry} from '@jahia/ui-extender';
import {Constants} from '~/ContentEditor/ContentEditor.constants';
import {EditPanelCompact} from './EditPanelCompact';
import {HeaderButtonActions, HeaderThreeDotsActions} from './HeaderActions';

jest.mock('./AdvancedModeButton', () => ({AdvancedModeButton: () => null}));
jest.mock('./ContentTypeChip', () => ({ContentTypeChip: () => null}));
jest.mock('./EditPanelLanguageSwitcher', () => ({EditPanelLanguageSwitcher: () => null}));
jest.mock('./HeaderBadges', () => ({HeaderBadges: () => null}));

const Shown = ({render: Render, ...others}) => <Render {...others}/>;
const Hidden = ({render: Render, ...others}) => <Render {...others} isVisible={false}/>;
Shown.propTypes = {render: PropTypes.elementType.isRequired};
Hidden.propTypes = {render: PropTypes.elementType.isRequired};

describe('EditPanelCompact', () => {
    beforeEach(() => {
        registry.clear();
        globalThis.contextJsParameters = {config: {jcontent: {'contentEditorQuickActionsButtons.limit': '1'}}};
        registry.add('action', 'ceEditTab', {
            targets: ['editHeaderTabsActions:1'],
            value: Constants.editPanel.editTab,
            displayableComponent: null
        });
    });

    it('places only the visible actions of content-editor/header/3dots', () => {
        const target = 'content-editor/header/3dots';
        registry.add('action', 'first', {targets: [`${target}:0`], component: Shown});
        registry.add('action', 'hidden', {targets: [`${target}:1`], component: Hidden});
        registry.add('action', 'second', {targets: [`${target}:2`], component: Shown});

        const wrapper = mount(<EditPanelCompact title="Title"/>);
        wrapper.update();

        expect(wrapper.find(HeaderButtonActions).prop('actionKeys')).toEqual(['first']);
        expect(wrapper.find(HeaderThreeDotsActions).prop('actionKeys')).toEqual(['second']);
    });
});
