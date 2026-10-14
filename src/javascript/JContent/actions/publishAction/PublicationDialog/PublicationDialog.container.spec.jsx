import React from 'react';
import {mount} from 'enzyme';
import {MockedProvider} from '@apollo/client/testing';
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
 * These two look trivial and are not. The container derives `rows`/`flat` from the query
 * result through useMemo, and re-seeds selection in an effect. When the hook returned a
 * fresh `[]` for an absent result, every render produced new identities, the effect re-ran,
 * and the dialog spun forever — a blank screen in the browser and a test that never ends.
 * A mount that simply TERMINATES is the assertion.
 */
describe('PublicationDialogContainer', () => {
    it('imports without throwing', () => {
        const mod = require('./PublicationDialog.container');
        expect(typeof mod.PublicationDialogContainer).toBe('function');
    });

    it('mounts and settles without looping', () => {
        const {PublicationDialogContainer} = require('./PublicationDialog.container');
        const w = mount(
            <MockedProvider addTypename={false} mocks={buildPublicationMocks(mockVariables)}>
                <PublicationDialogContainer
                    isOpen
                    uuids={['uuid-1']}
                    onClose={() => {}}
                    onExited={() => {}}
                />
            </MockedProvider>
        );
        expect(w.exists()).toBe(true);
    });
});
