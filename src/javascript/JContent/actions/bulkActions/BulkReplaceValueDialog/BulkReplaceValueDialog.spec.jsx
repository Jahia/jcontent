import React from 'react';
import {act} from 'react-dom/test-utils';
import {print} from 'graphql';
import {mount} from '@jahia/test-framework';
import {BulkReplaceValueDialog} from './BulkReplaceValueDialog';

const mockClient = {query: jest.fn(), mutate: jest.fn(), cache: {flushNodeEntryByPath: jest.fn()}};
const mockNotify = jest.fn();
const mockSiteLanguages = jest.fn();

jest.mock('@apollo/client', () => ({
    useApolloClient: () => mockClient
}));

jest.mock('react-redux', () => ({
    shallowEqual: jest.fn(),
    useSelector: selector => selector({site: 'test', language: 'en', uilang: 'en'})
}));

jest.mock('@jahia/data-helper', () => ({
    useSiteInfo: () => ({siteInfo: {languages: mockSiteLanguages()}})
}));

jest.mock('@jahia/ui-extender', () => ({
    registry: {
        find: () => [{key: 'image', selectableTypesTable: ['jmix:image']}],
        get: (type, key) => ({key})
    }
}));

jest.mock('~/ContentEditor/SelectorTypes/Picker/PickerDialog', () => ({
    PickerDialog: () => <div data-sel-role="picker-dialog"/>
}));

jest.mock('~/ContentEditor/SelectorTypes/Picker/configs/DefaultPickerConfig', () => ({
    DefaultPickerConfig: {selectableTypesTable: ['jnt:content']}
}));

jest.mock('~/ContentEditor/contexts/ContentEditor', () => {
    const {createContext} = jest.requireActual('react');
    return {ContentEditorContext: createContext({})};
});

jest.mock('~/JContent/JContent.utils', () => ({
    mergeDeep: (target, ...sources) => Object.assign(target, ...sources)
}));

jest.mock('../notifyBulkResult', () => ({
    useNotifyBulkResult: () => mockNotify
}));

jest.mock('~/JContent/JContent.refetches', () => ({
    triggerRefetchAll: jest.fn()
}));

const definition = (name, extra = {}) => ({
    name,
    displayName: name,
    requiredType: 'STRING',
    multiple: false,
    internationalized: false,
    mandatory: false,
    hidden: false,
    protected: false,
    constraints: [],
    ...extra
});

const definitions = [
    definition('author'),
    definition('teaser', {internationalized: true}),
    definition('image', {requiredType: 'WEAKREFERENCE', constraints: ['jmix:image']})
];

const pathsOf = count => Array.from({length: count}, (_, index) => `/sites/test/contents/item${index}`);
const nodeOf = path => ({
    uuid: `uuid-of-${path}`,
    path,
    displayName: path,
    primaryNodeType: {name: 'jnt:news', properties: definitions},
    mixinTypes: []
});

const role = (wrapper, name) => wrapper.find(`[data-sel-role="${name}"]`).hostNodes();
// The component that carries the role, in the row of this index: its props are what the editor acts on.
const component = (wrapper, name, index = 0) => {
    const scope = name === 'bulk-replace-publish' ? wrapper : wrapper.find('BulkFieldRow').at(index);
    return scope.find(`[data-sel-role="${name}"]`).first();
};

const offered = (wrapper, index) => component(wrapper, 'bulk-replace-field', index).props().data.map(item => item.value);

const render = async (paths = pathsOf(2)) => {
    let wrapper;
    await act(async () => {
        wrapper = mount(<BulkReplaceValueDialog isOpen paths={paths} onClose={jest.fn()}/>);
    });
    wrapper.update();
    return wrapper;
};

const change = (wrapper, name, index, ...args) => {
    act(() => {
        component(wrapper, name, index).props().onChange(...args);
    });
    wrapper.update();
};

const click = async (wrapper, name, index = 0) => {
    await act(async () => {
        role(wrapper, name).at(index).simulate('click');
    });
    wrapper.update();
};

const chooseField = (wrapper, index, key) => change(wrapper, 'bulk-replace-field', index, null, {value: key});
const type = (wrapper, index, value) => change(wrapper, 'bulk-replace-value', index, {target: {value}});

describe('BulkReplaceValueDialog', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockSiteLanguages.mockReturnValue([{language: 'en', activeInEdit: true, localizedDisplayName: 'English'}]);
        mockClient.query.mockImplementation(({variables}) => Promise.resolve({data: {jcr: {nodesByPath: variables.paths.map(nodeOf)}}}));
        mockClient.mutate.mockResolvedValue({});
    });

    afterEach(() => {
        delete window.authoringApi;
    });

    it('should read the fields of the selected items in batches', async () => {
        await render(pathsOf(120));
        expect(mockClient.query.mock.calls.map(([options]) => options.variables.paths.length)).toEqual([50, 50, 20]);
    });

    it('should start with one row that offers every common field and cannot be removed', async () => {
        const wrapper = await render();
        expect(role(wrapper, 'bulk-replace-row').length).toEqual(1);
        expect(offered(wrapper, 0)).toEqual(['author', 'image', 'teaser']);
        expect(role(wrapper, 'bulk-replace-remove-field').length).toEqual(0);
        expect(role(wrapper, 'bulk-replace-apply').props().disabled).toBe(true);
    });

    it('should add a row that does not offer the field of another row, and remove a row', async () => {
        const wrapper = await render();
        chooseField(wrapper, 0, 'author');
        await click(wrapper, 'bulk-replace-add-field');

        expect(role(wrapper, 'bulk-replace-row').length).toEqual(2);
        expect(offered(wrapper, 0)).toEqual(['author', 'image', 'teaser']);
        expect(offered(wrapper, 1)).toEqual(['image', 'teaser']);

        chooseField(wrapper, 1, 'teaser');
        expect(offered(wrapper, 0)).toEqual(['author', 'image']);

        await click(wrapper, 'bulk-replace-remove-field', 0);
        expect(role(wrapper, 'bulk-replace-row').length).toEqual(1);
        expect(component(wrapper, 'bulk-replace-field', 0).props().value).toEqual('teaser');
        expect(offered(wrapper, 0)).toEqual(['author', 'image', 'teaser']);
    });

    it('should not add more rows than there are fields', async () => {
        const wrapper = await render();
        await click(wrapper, 'bulk-replace-add-field');
        await click(wrapper, 'bulk-replace-add-field');
        expect(role(wrapper, 'bulk-replace-row').length).toEqual(3);
        expect(role(wrapper, 'bulk-replace-add-field').props().disabled).toBe(true);
    });

    it('should write the fields of every row with one mutation per item, and leave out a row without field', async () => {
        const wrapper = await render();
        chooseField(wrapper, 0, 'author');
        type(wrapper, 0, 'Jane');
        await click(wrapper, 'bulk-replace-add-field');
        chooseField(wrapper, 1, 'teaser');
        type(wrapper, 1, 'Hello');
        await click(wrapper, 'bulk-replace-add-field');

        await click(wrapper, 'bulk-replace-apply');

        expect(mockClient.mutate).toHaveBeenCalledTimes(1);
        const {mutation, variables} = mockClient.mutate.mock.calls[0][0];
        const printed = print(mutation);
        expect(printed.match(/mutateNode/g)).toHaveLength(2);
        expect(printed.match(/mutateProperty/g)).toHaveLength(4);
        expect(variables).toMatchObject({propertyF0: 'author', valueF0: 'Jane', propertyF1: 'teaser', valueF1: 'Hello', languageF1L0: 'en'});
        expect(mockNotify).toHaveBeenCalledWith({saved: pathsOf(2), failed: [], notProcessed: [], unchanged: []});
    });

    it('should let the editor choose the languages of a translated field when the site has several', async () => {
        mockSiteLanguages.mockReturnValue([
            {language: 'en', activeInEdit: true, localizedDisplayName: 'English'},
            {language: 'fr', activeInEdit: true, localizedDisplayName: 'French'},
            {language: 'de', activeInEdit: false, localizedDisplayName: 'German'}
        ]);
        const wrapper = await render();
        chooseField(wrapper, 0, 'author');
        expect(component(wrapper, 'bulk-replace-languages').length).toEqual(0);

        chooseField(wrapper, 0, 'teaser');
        type(wrapper, 0, 'Hello');
        expect(component(wrapper, 'bulk-replace-languages').props().data.map(item => item.value)).toEqual(['en', 'fr']);
        expect(component(wrapper, 'bulk-replace-languages').props().values).toEqual(['en']);

        change(wrapper, 'bulk-replace-languages', 0, null, {value: 'fr'});
        change(wrapper, 'bulk-replace-languages', 0, null, {value: 'en'});
        expect(component(wrapper, 'bulk-replace-languages').props().values).toEqual(['fr']);

        change(wrapper, 'bulk-replace-languages', 0, null, {value: 'fr'});
        expect(role(wrapper, 'bulk-replace-apply').props().disabled).toBe(true);

        change(wrapper, 'bulk-replace-languages', 0, null, {value: 'fr'});
        change(wrapper, 'bulk-replace-languages', 0, null, {value: 'en'});
        await click(wrapper, 'bulk-replace-apply');
        const {mutation, variables} = mockClient.mutate.mock.calls[0][0];
        expect(print(mutation).match(/setValue\(/g)).toHaveLength(4);
        expect(variables).toMatchObject({languageF0L0: 'fr', languageF0L1: 'en'});
    });

    it('should add values to the ones each item holds, and report the item that holds them all as unchanged', async () => {
        const keywords = definition('keywords', {multiple: true});
        const paths = pathsOf(2);
        mockClient.query.mockImplementation(({query, variables}) => Promise.resolve({data: {jcr: {nodesByPath: variables.paths.map(path => (
            print(query).includes('bulkHeldValues') ?
                {path, heldF0L0: {values: path === paths[0] ? ['red, dark'] : ['blue', 'red']}} :
                {...nodeOf(path), primaryNodeType: {name: 'jnt:news', properties: [keywords]}}
        ))}}}));
        const wrapper = await render(paths);
        chooseField(wrapper, 0, 'keywords');
        change(wrapper, 'bulk-replace-values', 0, {target: {value: 'red\nblue\n'}});
        expect(component(wrapper, 'bulk-replace-values').props().value).toEqual('red\nblue\n');
        change(wrapper, 'bulk-replace-mode', 0, null, 'append');
        await click(wrapper, 'bulk-replace-apply');

        expect(mockClient.query).toHaveBeenCalledTimes(2);
        expect(mockClient.query.mock.calls[1][0].variables).toEqual({nameF0L0: 'keywords', paths});
        expect(mockClient.mutate).toHaveBeenCalledTimes(1);
        const {mutation, variables} = mockClient.mutate.mock.calls[0][0];
        expect(print(mutation).match(/mutateNode/g)).toHaveLength(1);
        expect(variables).toMatchObject({path0: paths[0], valuesN0F0L0: ['red, dark', 'red', 'blue']});
        expect(mockNotify).toHaveBeenCalledWith({saved: [paths[0]], failed: [], notProcessed: [], unchanged: [paths[1]]});
    });

    it('should open the picker of a reference field in place of the dialog, and keep the chosen content', async () => {
        const wrapper = await render();
        chooseField(wrapper, 0, 'image');
        await click(wrapper, 'bulk-replace-pick');

        const picker = wrapper.find('PickerDialog');
        expect(picker.props()).toMatchObject({site: 'test', lang: 'en', isMultiple: false, initialSelectedItem: []});
        expect(picker.props().pickerConfig).toEqual({key: 'image', selectableTypesTable: ['jnt:content']});
        expect(role(wrapper, 'bulk-replace-dialog').length).toEqual(0);

        act(() => picker.props().onItemSelection([{uuid: 'uuid-1', displayName: 'A picture'}]));
        wrapper.update();
        expect(wrapper.find('PickerDialog').length).toEqual(0);
        expect(role(wrapper, 'bulk-replace-reference').text()).toEqual('A picture');

        await click(wrapper, 'bulk-replace-apply');
        expect(mockClient.mutate.mock.calls[0][0].variables).toMatchObject({propertyF0: 'image', typeF0: 'WEAKREFERENCE', valueF0: 'uuid-1'});
    });

    it('should give the dialog back when the picker is closed without a choice', async () => {
        const wrapper = await render();
        chooseField(wrapper, 0, 'image');
        await click(wrapper, 'bulk-replace-pick');
        act(() => wrapper.find('PickerDialog').props().onClose());
        wrapper.update();

        expect(role(wrapper, 'bulk-replace-row').length).toEqual(1);
        expect(role(wrapper, 'bulk-replace-reference').length).toEqual(0);
        expect(role(wrapper, 'bulk-replace-apply').props().disabled).toBe(true);
    });

    it('should not offer the publication without the publication dialog of jContent', async () => {
        const wrapper = await render();
        expect(role(wrapper, 'bulk-replace-publish').length).toEqual(0);
    });

    it('should open the publication of the saved items only, when asked', async () => {
        window.authoringApi = {openPublicationWorkflow: jest.fn()};
        mockClient.mutate.mockResolvedValue({errors: [{path: ['jcr', 'n1'], message: 'locked'}]});
        const wrapper = await render();
        chooseField(wrapper, 0, 'author');
        type(wrapper, 0, 'Jane');
        change(wrapper, 'bulk-replace-publish', 0, null, 'publish', true);
        await click(wrapper, 'bulk-replace-apply');

        expect(window.authoringApi.openPublicationWorkflow).toHaveBeenCalledWith(['uuid-of-/sites/test/contents/item0'], false, false, false);
    });

    it('should not open the publication when it is not asked', async () => {
        window.authoringApi = {openPublicationWorkflow: jest.fn()};
        const wrapper = await render();
        chooseField(wrapper, 0, 'author');
        type(wrapper, 0, 'Jane');
        await click(wrapper, 'bulk-replace-apply');

        expect(mockClient.mutate).toHaveBeenCalledTimes(1);
        expect(window.authoringApi.openPublicationWorkflow).not.toHaveBeenCalled();
    });
});
