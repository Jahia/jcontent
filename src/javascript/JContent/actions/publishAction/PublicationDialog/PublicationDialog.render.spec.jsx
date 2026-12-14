import React from 'react';
import {mount} from 'enzyme';
import {MockedProvider} from '@apollo/client/testing';
import {act} from 'react-dom/test-utils';
import {buildPublicationMocks, mockVariables} from './publication.mock';

jest.mock('react-redux', () => ({
    ...jest.requireActual('react-redux'),
    useSelector: sel => sel({language: 'en', uilang: 'en', site: 'luxe', jcontent: {selection: []}}),
    shallowEqual: () => false,
    useDispatch: () => () => {}
}));
jest.mock('~/JContent/JContent.refetches', () => ({triggerRefetchAll: () => {}}));
jest.mock('@jahia/react-material', () => ({useNotifications: () => ({notify: () => {}})}));

/*
 * The deep render, with the query resolved so the TABLE renders — not just the loader.
 *
 * Three separate crashes hid behind a loader-only mount, each of which unmounted the whole
 * dialog in the browser and showed a blank screen:
 *   - HeaderSelection calls instance.getToggleAllRowsSelectedProps(), which the selection
 *     plugin never created;
 *   - PublicationStatus reads node.aggregatedPublicationInfo on a synthesized group row;
 *   - CellStatus reads node.primaryNodeType.name on the same row.
 * The fixture contains a synthesized group row precisely so this test exercises them.
 */
const renderDialog = async () => {
    const {PublicationDialogContainer} = require('./PublicationDialog.container');
    let wrapper;
    await act(async () => {
        wrapper = mount(
            <MockedProvider addTypename={false} mocks={buildPublicationMocks(mockVariables)}>
                <PublicationDialogContainer
                    isOpen
                    uuids={['uuid-1']}
                    onClose={() => {}}
                    onExited={() => {}}
                />
            </MockedProvider>
        );
    });
    await act(async () => {
        await new Promise(resolve => {
            setTimeout(resolve, 50);
        });
    });
    wrapper.update();
    return wrapper;
};

// Mounting the full table in jsdom is slow: the first mount compiles the whole content-table
// chunk, which alone runs ~30s on a cold cache. The budget is for warm-up, not for the
// component - a real regression here fails on an assertion, not on the clock.
jest.setTimeout(120000);

describe('PublicationDialog deep render', () => {
    let errorSpy;

    beforeEach(() => {
        errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
        errorSpy.mockRestore();
    });

    it('renders the table, not the loader or the error state', async () => {
        const wrapper = await renderDialog();

        expect(wrapper.find('PublicationTable')).toHaveLength(1);
        expect(wrapper.find('[data-sel-role="publication-error"]')).toHaveLength(0);
        expect(wrapper.find('[data-sel-role="publication-empty"]')).toHaveLength(0);
    });

    it('renders a row per expanded item, including the synthesized group header', async () => {
        const wrapper = await renderDialog();
        const rows = wrapper.find('[data-cm-role="table-content-list-row"]');
        // 2 roots expanded: the real root + 4 children, the synthetic header + 1 child
        expect(rows.length).toBeGreaterThanOrEqual(6);
    });

    it('renders the select-all header checkbox without throwing', async () => {
        const wrapper = await renderDialog();
        expect(wrapper.find('HeaderSelection')).toHaveLength(1);
        expect(wrapper.find('HeaderSelection').find('Checkbox').length).toBeGreaterThan(0);
    });

    it('does not log a React render error', async () => {
        await renderDialog();
        const renderErrors = errorSpy.mock.calls
            .map(args => String(args[0]))
            .filter(message => message.includes('The above error occurred') || message.includes('Consider adding an error boundary'));
        expect(renderErrors).toEqual([]);
    });
});
