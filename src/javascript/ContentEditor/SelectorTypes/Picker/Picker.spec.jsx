import React from 'react';
import {createRoot} from 'react-dom/client';
import {act} from 'react-dom/test-utils';
import {Picker} from './Picker';
import {ReferenceCard} from '~/ContentEditor/DesignSystem/ReferenceCard';

jest.mock('formik', () => ({
    useFormikContext: () => ({setFieldValue: jest.fn(), setFieldTouched: jest.fn(), setFieldError: jest.fn()})
}));
jest.mock('react-redux', () => ({useDispatch: () => jest.fn()}));
jest.mock('~/ContentEditor/contexts', () => ({useContentEditorConfigContext: () => ({lang: 'en'})}));
jest.mock('~/ContentEditor/SelectorTypes/Picker/useExternalPickersInfo', () => ({
    useExternalPickersInfo: () => ({availableExternalPickerConfigs: [], externalPickerConfig: null, loading: false})
}));
jest.mock('./PickerDialog/PickerDialog', () => ({PickerDialog: () => null}));
jest.mock('~/ContentEditor/DesignSystem/OrderableValue/OrderableValue', () => ({
    OrderableValue: ({component}) => component
}));
jest.mock('~/ContentEditor/DesignSystem/ReferenceCard', () => ({ReferenceCard: jest.fn(() => null)}));

describe('Picker', () => {
    let container;
    let root;

    beforeAll(() => {
        globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    });

    beforeEach(() => {
        container = document.createElement('div');
        root = createRoot(container);
        ReferenceCard.mockClear();
    });

    afterEach(() => {
        act(() => root.unmount());
    });

    const renderPicker = fieldData => act(() => {
        root.render(
            <Picker
                field={{name: 'refs', multiple: true, readOnly: false, selectorOptions: [], valueConstraints: []}}
                value={fieldData.map(({uuid}) => uuid)}
                editorContext={{site: 'mySite'}}
                inputContext={{selectorType: {pickerConfig: {pickerInput: {usePickerInputData: () => ({fieldData})}}}}}
                onChange={jest.fn()}
                onBlur={jest.fn()}
            />
        );
    });

    it('should show the items of a multiple field whose picker config gives an item with a circular structure', () => {
        const node = {name: 'a'};
        node.self = node;
        const fieldData = [
            {uuid: 'uuid-a', name: 'a', thumbnail: 'a.png', node},
            {uuid: 'uuid-b', name: 'b', thumbnail: 'b.png'}
        ];

        expect(() => renderPicker(fieldData)).not.toThrow();

        const shown = ReferenceCard.mock.calls.map(([props]) => props.fieldData);
        expect(shown.map(({uuid}) => uuid)).toEqual(['uuid-a', 'uuid-b']);
        expect(shown.map(({thumbnail}) => thumbnail)).toEqual(['a.png', 'b.png']);
    });
});
