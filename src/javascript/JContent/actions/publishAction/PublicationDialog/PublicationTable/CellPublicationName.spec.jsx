import React from 'react';
import {shallow} from '@jahia/test-framework';
import {CellPublicationName} from './CellPublicationName';

jest.mock('react-i18next', () => ({useTranslation: () => ({t: key => key})}));

const page = {
    id: 'item-1',
    path: '/sites/luxe/home/about-us',
    name: 'about-us',
    isSynthetic: false,
    previewAvailable: true,
    displayableNode: null,
    primaryNodeType: {name: 'jnt:page', icon: '/icon'}
};

const render = (original, onPreview) => shallow(
    <CellPublicationName
        value={original.name}
        row={{id: original.id, original}}
        cell={{getCellProps: () => ({})}}
        column={{id: 'name', width: '200px'}}
        onPreview={onPreview}
    />
);

const link = wrapper => wrapper.find('[data-sel-role="publication-show-preview"]');

describe('CellPublicationName', () => {
    it('makes the name of a previewable row a button', () => {
        expect(link(render(page, () => {}))).toHaveLength(1);
    });

    it('keeps the name of a synthesized row plain', () => {
        expect(link(render({...page, id: 'structural:/x', isSynthetic: true}, () => {}))).toHaveLength(0);
    });

    it('keeps the name of a row with nothing to render plain', () => {
        expect(link(render({...page, previewAvailable: false, displayableNode: null}, () => {}))).toHaveLength(0);
    });

    it('keeps every name plain when the table offers no preview', () => {
        expect(link(render(page))).toHaveLength(0);
    });

    it('calls onPreview with the row without letting the click reach the row', () => {
        const onPreview = jest.fn();
        const stopPropagation = jest.fn();
        link(render(page, onPreview)).simulate('click', {stopPropagation});

        expect(onPreview).toHaveBeenCalledWith(page);
        expect(stopPropagation).toHaveBeenCalled();
    });
});
