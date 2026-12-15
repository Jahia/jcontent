import React, {useState} from 'react';
import PropTypes from 'prop-types';
import {mount, shallow} from 'enzyme';
import {act} from 'react-dom/test-utils';
import {registry} from '@jahia/ui-extender';
import {useHeaderActions} from './useHeaderActions';
import HeaderThreeDotsActions from './HeaderThreeDotsActions';

const target = 'test/header';

const Shown = ({render: Render, ...others}) => <Render {...others}/>;
const HiddenByProp = ({render: Render, ...others}) => <Render {...others} isVisible={false}/>;
const HiddenByAbsence = () => null;

let setToggleVisible;
const Toggle = ({render: Render, ...others}) => {
    const [isVisible, setIsVisible] = useState(false);
    setToggleVisible = setIsVisible;
    return isVisible ? <Render {...others}/> : null;
};

const actionPropTypes = {render: PropTypes.elementType.isRequired};
Shown.propTypes = actionPropTypes;
HiddenByProp.propTypes = actionPropTypes;
Toggle.propTypes = actionPropTypes;

const addAction = (key, priority, component) => {
    registry.add('action', key, {targets: [`${target}:${priority}`], component});
};

const Header = () => {
    const {buttonActionKeys, menuActionKeys, visibilityProbes} = useHeaderActions(target);
    return (
        <div data-buttons={buttonActionKeys.join(',')} data-menu={menuActionKeys.join(',')}>
            {visibilityProbes}
        </div>
    );
};

const placement = wrapper => {
    wrapper.update();
    const div = wrapper.find('div').first();
    return {buttons: div.prop('data-buttons'), menu: div.prop('data-menu')};
};

describe('useHeaderActions', () => {
    beforeEach(() => {
        registry.clear();
        global.contextJsParameters = {config: {jcontent: {}}};
    });

    it('shows no menu when every action past the buttons hides itself', () => {
        addAction('wip', 0, Shown);
        addAction('copyLanguage', 1, Shown);
        addAction('visibility', 2, Shown);
        addAction('vanityUrls', 3, HiddenByProp);
        addAction('restore', 3, HiddenByProp);
        addAction('copyAll', 5.5, HiddenByAbsence);

        expect(placement(mount(<Header/>))).toEqual({buttons: 'wip,copyLanguage,visibility', menu: ''});
    });

    it('fills the buttons with visible actions before it fills the menu', () => {
        global.contextJsParameters.config.jcontent['contentEditorQuickActionsButtons.limit'] = '2';
        addAction('first', 0, Shown);
        addAction('hiddenByProp', 1, HiddenByProp);
        addAction('second', 2, Shown);
        addAction('hiddenByAbsence', 3, HiddenByAbsence);
        addAction('third', 4, Shown);

        expect(placement(mount(<Header/>))).toEqual({buttons: 'first,second', menu: 'third'});
    });

    it('counts an action without a component as visible', () => {
        registry.add('action', 'plain', {targets: [`${target}:0`]});

        expect(placement(mount(<Header/>))).toEqual({buttons: 'plain', menu: ''});
    });

    it('moves the actions when one shows or hides itself', () => {
        global.contextJsParameters.config.jcontent['contentEditorQuickActionsButtons.limit'] = '1';
        addAction('toggle', 0, Toggle);
        addAction('other', 1, Shown);
        const wrapper = mount(<Header/>);
        expect(placement(wrapper)).toEqual({buttons: 'other', menu: ''});

        act(() => setToggleVisible(true));
        expect(placement(wrapper)).toEqual({buttons: 'toggle', menu: 'other'});

        act(() => setToggleVisible(false));
        expect(placement(wrapper)).toEqual({buttons: 'other', menu: ''});
    });
});

describe('HeaderThreeDotsActions', () => {
    it('renders nothing without an action', () => {
        expect(shallow(<HeaderThreeDotsActions actionKeys={[]}/>).isEmptyRender()).toBe(true);
    });

    it('renders the button of the menu with an action', () => {
        expect(shallow(<HeaderThreeDotsActions actionKeys={['copyAll']}/>).isEmptyRender()).toBe(false);
    });
});
