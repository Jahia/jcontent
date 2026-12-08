import {visit} from 'graphql';
import {EditFormQuery} from './edit.gql-queries';
import {CreateFormQuery} from './create.gql-queries';

const nodeDataFields = query => {
    const fields = [];
    visit(query, {
        Field(node) {
            if (node.alias?.value === 'result' && node.name.value === 'nodeById') {
                fields.push(...node.selectionSet.selections.map(selection => selection.name?.value));
            }
        }
    });
    return fields;
};

describe('nodeData of the content editor', () => {
    // The Version History tab of the content-versioning module reads ctx.nodeData.isExternal in its isDisplayable function
    it.each([
        ['edit', EditFormQuery],
        ['create', CreateFormQuery]
    ])('selects isExternal in the %s mode', (mode, query) => {
        expect(nodeDataFields(query)).toContain('isExternal');
    });
});
