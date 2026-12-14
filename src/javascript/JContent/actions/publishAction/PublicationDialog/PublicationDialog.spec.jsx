import React from 'react';
import {shallow} from '@jahia/test-framework';
import {PublicationDialog} from './PublicationDialog';
import {buildPublicationTree, getDefaultSelection} from './publicationTree';
import {publicationInfosFixture} from './publication.fixture';

const {rows, flat} = buildPublicationTree(publicationInfosFixture);

const defaultProps = {
    isOpen: true,
    isLoading: false,
    isPublishing: false,
    hasError: false,
    rows,
    flat,
    openIds: rows.map(row => row.id),
    selection: getDefaultSelection(flat),
    name: 'about-us',
    summary: {pages: 1, contents: 3, removals: 0, removalPages: 0, blocked: 0},
    isPublishDisabled: false,
    onToggleOpen: () => {},
    onToggleRow: () => {},
    onToggleAll: () => {},
    onNameChange: () => {},
    onPublish: () => {},
    onClose: () => {},
    onExited: () => {}
};

const render = overrides => shallow(<PublicationDialog {...defaultProps} {...overrides}/>);
const button = (wrapper, role) => wrapper.find('Button').filterWhere(b => b.prop('data-sel-role') === role);

describe('PublicationDialog', () => {
    it('renders the table once items have loaded', () => {
        const wrapper = render();
        expect(wrapper.find('PublicationTable')).toHaveLength(1);
        expect(wrapper.find('Loader')).toHaveLength(0);
    });

    it('shows a loader instead of the table while loading', () => {
        const wrapper = render({isLoading: true});
        expect(wrapper.find('Loader')).toHaveLength(1);
        expect(wrapper.find('PublicationTable')).toHaveLength(0);
    });

    it('shows the load error instead of the table', () => {
        const wrapper = render({hasError: true});
        expect(wrapper.find('[data-sel-role="publication-error"]')).toHaveLength(1);
        expect(wrapper.find('PublicationTable')).toHaveLength(0);
    });

    it('shows the empty state when there is nothing to publish', () => {
        const wrapper = render({rows: [], flat: []});
        expect(wrapper.find('[data-sel-role="publication-empty"]')).toHaveLength(1);
        expect(wrapper.find('PublicationTable')).toHaveLength(0);
    });

    describe('the publish button', () => {
        it('is enabled when something publishable is selected', () => {
            expect(button(render(), 'publication-publish').prop('isDisabled')).toBe(false);
        });

        it('is disabled when the selection yields nothing to publish', () => {
            expect(button(render({isPublishDisabled: true}), 'publication-publish').prop('isDisabled')).toBe(true);
        });

        it('is disabled while a publish is in flight', () => {
            expect(button(render({isPublishing: true}), 'publication-publish').prop('isDisabled')).toBe(true);
        });

        it('calls onPublish when clicked', () => {
            let called = false;
            button(render({onPublish: () => {
                called = true;
            }}), 'publication-publish').prop('onClick')();
            expect(called).toBe(true);
        });
    });

    it('calls onClose from cancel', () => {
        let called = false;
        button(render({onClose: () => {
            called = true;
        }}), 'publication-cancel').prop('onClick')();
        expect(called).toBe(true);
    });

    it('reports the name length against the limit', () => {
        const wrapper = render({name: 'about-us'});
        const counters = wrapper.find('Typography').filterWhere(n => n.prop('children') === '8 / 120');
        expect(counters).toHaveLength(1);
    });

    it('propagates a name change', () => {
        let value = null;
        render({onNameChange: next => {
            value = next;
        }}).find('Input').prop('onChange')({target: {value: 'release-notes'}});
        expect(value).toBe('release-notes');
    });
});
