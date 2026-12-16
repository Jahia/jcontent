import React from 'react';
import {mount} from 'enzyme';
import {act} from 'react-dom/test-utils';
import {ApolloClient, ApolloLink, ApolloProvider, InMemoryCache, Observable, gql} from '@apollo/client';
import {useUnsavedValues} from './useUnsavedValues';

jest.mock('formik', () => ({useFormikContext: () => ({dirty: false, values: {}})}));
jest.mock('@jahia/ui-extender', () => ({registry: {find: jest.fn(() => [])}}));
jest.mock('~/ContentEditor/utils', () => ({getDataToMutate: jest.fn(), getChildrenOrder: jest.fn()}));
jest.mock('~/JContent/preview/useContentPreview', () => ({useUnsavedValuesContext: () => ({})}));
const mockNodeData = {uuid: 'node-uuid', name: 'text', primaryNodeType: {name: 'jnt:text'}, properties: []};
const mockI18nContext = {};
const mockSections = [];
jest.mock('~/ContentEditor/contexts', () => ({
    useContentEditorContext: () => ({nodeData: mockNodeData, lang: 'en', i18nContext: mockI18nContext}),
    useContentEditorSectionContext: () => ({sections: mockSections})
}));

// The type policies of Jahia/app-shell 4.1.0 (src/javascript/apollo/client.js): the jcr root reads the JCRQuery of its
// workspace, whatever its other arguments.
const appShellCache = () => new InMemoryCache({
    typePolicies: {
        ROOT_QUERY: {
            queryType: true,
            fields: {
                jcr: (existingData, {args, toReference}) => existingData || toReference({__typename: 'JCRQuery', workspace: args?.workspace || 'EDIT'})
            }
        },
        JCRQuery: {keyFields: ['workspace']}
    }
});

// The edit form reads the jcr root first, so the cache holds the JCRQuery of the EDIT workspace.
const EditFormQuery = gql`
    query editForm {
        jcr(workspace: EDIT) {
            workspace
        }
    }
`;

const Probe = () => {
    const {isSupported} = useUnsavedValues();
    return <div data-supported={String(isSupported)}/>;
};

// A client on a cache that holds the jcr root, with a server that gives the answer to every operation.
const createClient = answer => {
    const operations = [];
    const link = new ApolloLink(operation => {
        operations.push(operation.operationName);
        return answer instanceof Error ? new Observable(observer => observer.error(answer)) : Observable.of(answer);
    });
    const cache = appShellCache();
    cache.writeQuery({query: EditFormQuery, data: {jcr: {__typename: 'JCRQuery', workspace: 'EDIT'}}});
    return {operations, cache, client: new ApolloClient({cache, link})};
};

const mountOn = async client => {
    const cmp = mount(<ApolloProvider client={client}><Probe/></ApolloProvider>);
    await act(async () => {
        await new Promise(resolve => {
            setTimeout(resolve, 0);
        });
    });
    cmp.update();
    return cmp;
};

const mountProbe = async answer => {
    const {operations, cache, client} = createClient(answer);
    const cmp = await mountOn(client);
    return {operations, cache, isSupported: cmp.find('div').prop('data-supported')};
};

describe('useUnsavedValues with the cache of app-shell', () => {
    it('asks the server, which an older server refuses, though the cache holds the jcr root', async () => {
        const info = jest.spyOn(console, 'info').mockImplementation(() => {});
        try {
            const {operations, isSupported} = await mountProbe({errors: [{message: 'Unknown argument "unsavedValues" on field "jcr"'}]});

            expect(operations).toEqual(['unsavedValuesSupport']);
            expect(isSupported).toBe('false');
        } finally {
            info.mockRestore();
        }
    });

    it('asks the server once for a node, and a new mount of the preview reads the answer', async () => {
        const {operations, client} = createClient({data: {jcr: {__typename: 'JCRQuery', workspace: 'EDIT'}}});
        const first = await mountOn(client);
        first.unmount();

        const second = mount(<ApolloProvider client={client}><Probe/></ApolloProvider>);
        expect(second.find('div').prop('data-supported')).toBe('true');
        await mountOn(client);
        expect(operations).toEqual(['unsavedValuesSupport']);
    });

    it('asks the server again for another node', async () => {
        const {operations, client} = createClient({data: {jcr: {__typename: 'JCRQuery', workspace: 'EDIT'}}});
        (await mountOn(client)).unmount();

        mockNodeData.uuid = 'other-uuid';
        try {
            await mountOn(client);
            expect(operations).toEqual(['unsavedValuesSupport', 'unsavedValuesSupport']);
        } finally {
            mockNodeData.uuid = 'node-uuid';
        }
    });

    it('asks a refusing server once for a mounted preview, and again in a new mount', async () => {
        const info = jest.spyOn(console, 'info').mockImplementation(() => {});
        try {
            const {operations, client} = createClient({errors: [{message: 'The unsaved values of this query could not open'}]});
            const first = await mountOn(client);
            await act(async () => {
                await client.reFetchObservableQueries();
            });

            expect(first.find('div').prop('data-supported')).toBe('false');
            expect(operations).toEqual(['unsavedValuesSupport']);
            expect(info).toHaveBeenCalledTimes(1);

            first.unmount();
            await mountOn(client);
            expect(operations).toEqual(['unsavedValuesSupport', 'unsavedValuesSupport']);
        } finally {
            info.mockRestore();
        }
    });

    it('asks again after a network error', async () => {
        const log = jest.spyOn(console, 'error').mockImplementation(() => {});
        try {
            const {operations, client} = createClient(new Error('Failed to fetch'));
            (await mountOn(client)).unmount();
            const second = await mountOn(client);

            expect(second.find('div').prop('data-supported')).toBe('false');
            expect(operations).toEqual(['unsavedValuesSupport', 'unsavedValuesSupport']);
        } finally {
            log.mockRestore();
        }
    });

    it('keeps the answer of the server out of the shared cache', async () => {
        const {operations, cache, isSupported} = await mountProbe({data: {jcr: {__typename: 'JCRQuery', workspace: 'EDIT'}}});

        expect(operations).toEqual(['unsavedValuesSupport']);
        expect(isSupported).toBe('true');
        expect(JSON.stringify(cache.extract())).not.toContain('unsavedValues');
    });
});
