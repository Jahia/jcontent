import React from 'react';
import PropTypes from 'prop-types';
import {mount} from 'enzyme';
import {registry} from '@jahia/ui-extender';
import {EditPanelHeader} from './EditPanelHeader';
import {HeaderButtonActions, HeaderThreeDotsActions} from '../HeaderActions';

jest.mock('~/ContentEditor/contexts/ContentEditor', () => ({
    ...jest.requireActual('~/ContentEditor/contexts/ContentEditor'),
    useContentEditorContext: () => ({nodeData: {path: '/sites/digitall/home'}, site: 'digitall', mode: 'edit'})
}));
jest.mock('@jahia/data-helper', () => ({
    ...jest.requireActual('@jahia/data-helper'),
    useNodeChecks: () => ({checksResult: false})
}));
jest.mock('~/ContentEditor/editorTabs/engineTabs/useEngineTabAvailability', () => ({
    useEngineTabAvailability: () => ({engineTabs: [], engineTabIds: []})
}));
jest.mock('~/ContentEditor/editorTabs/engineTabs/useOpenEngineTabsWithConfirmation', () => ({
    useOpenEngineTabsWithConfirmation: () => ({openTabs: jest.fn(), confirmationDialog: null})
}));
jest.mock('./ContentPath', () => ({ContentPath: () => null}));
jest.mock('./PublishMenu', () => ({PublishMenu: () => null}));
jest.mock('../ContentTypeChip', () => ({ContentTypeChip: () => null}));
jest.mock('../EditPanelLanguageSwitcher', () => ({EditPanelLanguageSwitcher: () => null}));
jest.mock('../HeaderBadges', () => ({HeaderBadges: () => null}));

const Shown = ({render: Render, ...others}) => <Render {...others}/>;
const Hidden = ({render: Render, ...others}) => <Render {...others} isVisible={false}/>;
Shown.propTypes = {render: PropTypes.elementType.isRequired};
Hidden.propTypes = {render: PropTypes.elementType.isRequired};

describe('EditPanelHeader', () => {
    beforeEach(() => {
        registry.clear();
        globalThis.contextJsParameters = {config: {jcontent: {'contentEditorQuickActionsButtons.limit': '1'}}};
    });

    it.each(['content-editor/header/3dots', 'translate/header/3dots'])('places only the visible actions of %s', target => {
        registry.add('action', 'first', {targets: [`${target}:0`], component: Shown});
        registry.add('action', 'hidden', {targets: [`${target}:1`], component: Hidden});
        registry.add('action', 'second', {targets: [`${target}:2`], component: Shown});

        const wrapper = mount(<EditPanelHeader title="Title" targetActionKey={target}/>);
        wrapper.update();

        expect(wrapper.find(HeaderButtonActions).prop('actionKeys')).toEqual(['first']);
        expect(wrapper.find(HeaderThreeDotsActions).prop('actionKeys')).toEqual(['second']);
    });
});
