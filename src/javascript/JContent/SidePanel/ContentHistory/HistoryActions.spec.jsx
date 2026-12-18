import React from 'react';
import {mount, shallow} from 'enzyme';
import {Button, Tooltip} from '@jahia/moonstone';
import {DisplayActions} from '@jahia/ui-extender';
import i18next from 'i18next';
import en from '../../../../main/resources/javascript/locales/en.json';
import fr from '../../../../main/resources/javascript/locales/fr.json';
import de from '../../../../main/resources/javascript/locales/de.json';
import {getActionTooltip, HistoryActions} from './HistoryActions';

jest.mock('@jahia/ui-extender', () => ({DisplayActions: () => null}));
jest.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (key, options) => {
            if (options?.reason) {
                return `${key}(${options.label}, ${options.reason})`;
            }

            return options ? `translated_${key}(${Object.values(options).join(', ')})` : `translated_${key}`;
        }
    })
}));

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
        expect(action.find(Tooltip).prop('label'))
            .toBe('jcontent:label.contentEditor.history.actionTooltip(translated_label.viewVersions, translated_label.noVersion)');
    });

    it('passes the params and the tooltip props of an action to the tooltip of a narrow row', () => {
        const action = renderAction(true, {
            buttonLabelParams: {count: 2},
            tooltipLabel: 'label.noVersion',
            tooltipParams: {language: 'fr'},
            tooltipProps: {className: 'history-action-tooltip'}
        });

        expect(action.find(Tooltip).prop('label'))
            .toBe('jcontent:label.contentEditor.history.actionTooltip(translated_label.viewVersions(2), translated_label.noVersion(fr))');
        expect(action.find(Tooltip).prop('className')).toBe('history-action-tooltip');
    });

    it('keeps the tooltip text that an action gives in a narrow row', () => {
        const action = renderAction(true, {tooltipLabel: 'label.noVersion', tooltipProps: {label: 'Opens the versions'}});

        expect(action.find(Tooltip).prop('label')).toBe('Opens the versions');
    });

    it.each([undefined, ''])('shows the reason alone in the tooltip of a narrow row when the label is %p', buttonLabel => {
        const action = renderAction(true, {buttonLabel, tooltipLabel: 'label.locked'});

        expect(action.find(Tooltip).prop('label')).toBe('translated_label.locked');
    });
});

describe('getActionTooltip', () => {
    let i18n;
    beforeAll(async () => {
        i18n = i18next.createInstance();
        await i18n.init({fallbackLng: 'en', resources: {en: {jcontent: en}, fr: {jcontent: fr}, de: {jcontent: de}}});
    });

    it.each([
        ['en', 'View versions: Can\'t open <this> & that'],
        ['fr', 'View versions : Can\'t open <this> & that'],
        ['de', 'View versions: Can\'t open <this> & that']
    ])('joins the label and the reason as the %s locale writes them, with no escaped character', (language, tooltip) => {
        expect(getActionTooltip(i18n.getFixedT(language, 'jcontent'), 'View versions', 'Can\'t open <this> & that')).toBe(tooltip);
    });
});
