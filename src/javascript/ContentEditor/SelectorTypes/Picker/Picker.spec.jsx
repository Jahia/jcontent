import React, {act} from 'react';
import {createRoot} from 'react-dom/client';
import {Picker} from './Picker';

const mockSetFieldValue = jest.fn();
const onChange = jest.fn();
const mockOrderableValues = [];

jest.mock('formik', () => ({
    useFormikContext: () => ({setFieldValue: mockSetFieldValue, setFieldTouched: jest.fn(), setFieldError: jest.fn()})
}));
jest.mock('react-redux', () => ({useDispatch: () => jest.fn()}));
jest.mock('~/ContentEditor/contexts', () => ({useContentEditorConfigContext: () => ({lang: 'en'})}));
jest.mock('~/ContentEditor/SelectorTypes/Picker/useExternalPickersInfo', () => ({
    useExternalPickersInfo: () => ({availableExternalPickerConfigs: [], externalPickerConfig: null, loading: false})
}));
jest.mock('./PickerDialog/PickerDialog', () => ({PickerDialog: () => null}));
jest.mock('~/ContentEditor/DesignSystem/OrderableValue/OrderableValue', () => ({
    OrderableValue: props => {
        mockOrderableValues[props.index] = props;
        return props.component;
    }
}));
jest.mock('~/ContentEditor/DesignSystem/ReferenceCard', () => ({
    ReferenceCard: ({cardAction}) => cardAction || null
}));

describe('Picker', () => {
    let container;
    let root;

    beforeAll(() => {
        globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    });

    beforeEach(() => {
        container = document.createElement('div');
        root = createRoot(container);
        mockSetFieldValue.mockClear();
        onChange.mockClear();
        mockOrderableValues.length = 0;
    });

    afterEach(() => {
        act(() => root.unmount());
    });

    // The value holds a reference to a deleted node, X, that the picker input data does not return.
    // The server refuses to save a reference to a missing node, so each action saves the found references only.
    const value = ['uuid-a', 'uuid-x', 'uuid-b'];
    const fieldData = [
        {uuid: 'uuid-a', name: 'a'},
        {uuid: 'uuid-b', name: 'b'}
    ];

    const renderPicker = () => act(() => {
        root.render(
            <Picker
                field={{name: 'refs', displayName: 'Refs', multiple: true, readOnly: false, selectorOptions: [], valueConstraints: []}}
                value={value}
                editorContext={{site: 'mySite'}}
                inputContext={{selectorType: {pickerConfig: {pickerInput: {usePickerInputData: () => ({fieldData})}}}}}
                onChange={onChange}
                onBlur={jest.fn()}
            />
        );
    });

    const click = selector => act(() => {
        container.querySelector(`[data-sel-action="${selector}"]`).click();
    });

    it.each(['moveUp_1', 'moveToFirst_1', 'moveDown_0', 'moveToLast_0'])('should move the item shown when a value holds a missing reference on %s', action => {
        renderPicker();

        click(action);

        expect(mockSetFieldValue).toHaveBeenCalledWith('refs', ['uuid-b', 'uuid-a']);
    });

    it('should save the found references in the dropped order when an item is dragged', () => {
        renderPicker();

        act(() => mockOrderableValues[1].onValueReorder(1, 0));
        act(() => mockOrderableValues[0].onValueReorderDropped());

        expect(mockSetFieldValue).toHaveBeenCalledWith('refs', ['uuid-b', 'uuid-a']);
    });

    it('should save the other found references when an item is removed', () => {
        renderPicker();

        act(() => mockOrderableValues[1].onFieldRemove(1));

        expect(onChange).toHaveBeenCalledWith(['uuid-a']);
    });
});
