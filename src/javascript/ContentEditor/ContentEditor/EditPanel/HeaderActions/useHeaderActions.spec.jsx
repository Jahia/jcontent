import React, {useState} from 'react';
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import PropTypes from 'prop-types';
import {mount} from 'enzyme';
import {act} from 'react-dom/test-utils';
import {registry} from '@jahia/ui-extender';
import {Button, Menu} from '@jahia/moonstone';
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

let setFlipVisible;
const Flip = ({render: Render, ...others}) => {
    const [isVisible, setIsVisible] = useState(false);
    setFlipVisible = setIsVisible;
    return <Render {...others} isVisible={isVisible}/>;
};

let setSecondRenderShown;
const RendersTwice = ({render: Render, ...others}) => {
    const [isSecondShown, setIsSecondShown] = useState(true);
    setSecondRenderShown = setIsSecondShown;
    return (
        <>
            <Render {...others}/>
            {isSecondShown && <Render {...others}/>}
        </>
    );
};

const actionPropTypes = {render: PropTypes.elementType.isRequired};
Shown.propTypes = actionPropTypes;
HiddenByProp.propTypes = actionPropTypes;
Toggle.propTypes = actionPropTypes;
Flip.propTypes = actionPropTypes;
RendersTwice.propTypes = actionPropTypes;

const addAction = (key, priority, component) => {
    registry.add('action', key, {targets: [`${target}:${priority}`], component});
};

const setLimit = limit => {
    globalThis.contextJsParameters.config.jcontent['contentEditorQuickActionsButtons.limit'] = limit;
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
        globalThis.contextJsParameters = {config: {jcontent: {}}};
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
        setLimit('2');
        addAction('first', 0, Shown);
        addAction('hiddenByProp', 1, HiddenByProp);
        addAction('second', 2, Shown);
        addAction('hiddenByAbsence', 3, HiddenByAbsence);
        addAction('third', 4, Shown);

        expect(placement(mount(<Header/>))).toEqual({buttons: 'first,second', menu: 'third'});
    });

    it('places the actions in priority order, whatever their registration order', () => {
        addAction('alpha', 2, Shown);
        addAction('zulu', 1, Shown);

        expect(placement(mount(<Header/>))).toEqual({buttons: 'zulu,alpha', menu: ''});
    });

    it('counts an action without a component as visible', () => {
        registry.add('action', 'plain', {targets: [`${target}:0`]});

        expect(placement(mount(<Header/>))).toEqual({buttons: 'plain', menu: ''});
    });

    it('moves the actions when one shows or hides its renderer', () => {
        setLimit('1');
        addAction('toggle', 0, Toggle);
        addAction('other', 1, Shown);
        const wrapper = mount(<Header/>);
        expect(placement(wrapper)).toEqual({buttons: 'other', menu: ''});

        act(() => setToggleVisible(true));
        expect(placement(wrapper)).toEqual({buttons: 'toggle', menu: 'other'});

        act(() => setToggleVisible(false));
        expect(placement(wrapper)).toEqual({buttons: 'other', menu: ''});
    });

    it('moves the actions when one changes its isVisible prop', () => {
        setLimit('1');
        addAction('flip', 0, Flip);
        addAction('other', 1, Shown);
        const wrapper = mount(<Header/>);
        expect(placement(wrapper)).toEqual({buttons: 'other', menu: ''});

        act(() => setFlipVisible(true));
        expect(placement(wrapper)).toEqual({buttons: 'flip', menu: 'other'});

        act(() => setFlipVisible(false));
        expect(placement(wrapper)).toEqual({buttons: 'other', menu: ''});
    });

    it('keeps an action that still shows one of its renderers', () => {
        addAction('twice', 0, RendersTwice);
        const wrapper = mount(<Header/>);
        expect(placement(wrapper)).toEqual({buttons: 'twice', menu: ''});

        act(() => setSecondRenderShown(false));
        expect(placement(wrapper)).toEqual({buttons: 'twice', menu: ''});
    });

    it('places the actions before the first paint', () => {
        addAction('wip', 0, Shown);
        const container = document.createElement('div');

        // Before flushSync returns, React applies the updates of the layout effects, and not those of the passive effects
        flushSync(() => createRoot(container).render(<Header/>));
        expect(container.firstChild.dataset.buttons).toBe('wip');
    });

    it('puts every action in the menu with a negative limit', () => {
        setLimit('-1');
        addAction('first', 0, Shown);
        addAction('second', 1, Shown);

        expect(placement(mount(<Header/>))).toEqual({buttons: '', menu: 'first,second'});
    });

    it.each(['1abc', '1.9'])('reads the leading whole number of the limit %p', limit => {
        setLimit(limit);
        addAction('first', 0, Shown);
        addAction('second', 1, Shown);

        expect(placement(mount(<Header/>))).toEqual({buttons: 'first', menu: 'second'});
    });

    it.each([undefined, 'abc'])('shows 5 buttons with the limit %p', limit => {
        setLimit(limit);
        ['a', 'b', 'c', 'd', 'e', 'f'].forEach((key, index) => addAction(key, index, Shown));

        expect(placement(mount(<Header/>))).toEqual({buttons: 'a,b,c,d,e', menu: 'f'});
    });
});

describe('HeaderThreeDotsActions', () => {
    const {ResizeObserver} = globalThis;

    beforeAll(() => {
        // Jsdom has no ResizeObserver, which the moonstone Menu reads once it opens
        globalThis.ResizeObserver = jest.fn(() => ({observe: jest.fn(), unobserve: jest.fn(), disconnect: jest.fn()}));
    });

    afterAll(() => {
        globalThis.ResizeObserver = ResizeObserver;
    });

    beforeEach(() => {
        registry.clear();
        addAction('copyAll', 0, Shown);
    });

    it('renders nothing without an action', () => {
        expect(mount(<HeaderThreeDotsActions actionKeys={[]}/>).isEmptyRender()).toBe(true);
    });

    it('renders a menu button that holds the actions of its keys', () => {
        const wrapper = mount(<HeaderThreeDotsActions actionKeys={['copyAll']}/>);

        expect(wrapper.find(Button)).toHaveLength(1);
        expect(React.Children.map(wrapper.find(Menu).prop('children'), child => child.props.actionKey)).toEqual(['copyAll']);
    });

    it('stays closed when its actions come back after it emptied', () => {
        let setHeldActionKeys;
        const Holder = () => {
            const [actionKeys, setActionKeys] = useState(['copyAll']);
            setHeldActionKeys = setActionKeys;
            return <HeaderThreeDotsActions actionKeys={actionKeys}/>;
        };

        const wrapper = mount(<Holder/>);
        act(() => wrapper.find(Button).prop('onClick')());
        wrapper.update();
        expect(wrapper.find(Menu).prop('isDisplayed')).toBe(true);

        act(() => setHeldActionKeys([]));
        act(() => setHeldActionKeys(['copyAll']));
        wrapper.update();
        expect(wrapper.find(Menu).prop('isDisplayed')).toBe(false);
    });
});
