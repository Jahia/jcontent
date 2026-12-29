import {buildPublicationTree, getDefaultSelection} from '../../publicationTree';
import {rowCheckboxState} from './useLocalRowSelection';

const item = (path, extra = {}) => ({
    id: `en/${path}`,
    nodeIdentifier: path,
    nodePath: path,
    nodeTitle: path.split('/').pop(),
    publicationStatus: 'NOT_PUBLISHED',
    publishable: true,
    allowedToPublishWithoutWorkflow: true,
    publicationRootNodePath: '/sites/s/home/page',
    publicationRootNodePathIndex: 0,
    ...extra
});

const PAGE = '/sites/s/home/page';
const asRow = original => ({original});

describe('rowCheckboxState', () => {
    const build = (pageExtra, requested = []) => buildPublicationTree([
        item(PAGE, pageExtra),
        item(`${PAGE}/main/a`),
        item(`${PAGE}/main/b`)
    ], requested);

    it('draws a blocked row unchecked and disabled even when all its children are ticked', () => {
        const {rows, flat} = build({publicationStatus: 'MANDATORY_LANGUAGE_UNPUBLISHABLE', publishable: false});
        const page = rows[0];

        expect(page.blockedReason).toBe('mandatoryLanguage');
        expect(rowCheckboxState(asRow(page), getDefaultSelection(flat)))
            .toEqual({checked: false, indeterminate: false, disabled: true});
    });

    it('never draws a blocked row as partly ticked', () => {
        const {rows, flat} = build({workInProgress: true, publishable: false});
        const page = rows[0];
        const selection = new Set([flat.find(row => row.nodePath === `${PAGE}/main/a`).id]);

        expect(rowCheckboxState(asRow(page), selection).indeterminate).toBe(false);
    });

    it('keeps a blocked row unticked even when the publisher acted on it', () => {
        const {rows, flat} = build({publicationStatus: 'MANDATORY_LANGUAGE_UNPUBLISHABLE', publishable: false}, [PAGE]);

        expect(rows[0].isLockedRow).toBe(true);
        expect(rowCheckboxState(asRow(rows[0]), getDefaultSelection(flat)))
            .toEqual({checked: false, indeterminate: false, disabled: true});
    });

    it('leaves the children of a blocked row selectable on their own', () => {
        const {rows, flat} = build({publicationStatus: 'MANDATORY_LANGUAGE_UNPUBLISHABLE', publishable: false});
        const [child] = rows[0].subRows;

        expect(rowCheckboxState(asRow(child), getDefaultSelection(flat)))
            .toEqual({checked: true, indeterminate: false, disabled: false});
        expect(rowCheckboxState(asRow(child), new Set()))
            .toEqual({checked: false, indeterminate: false, disabled: false});
    });

    it('keeps a structural row tri-state over its children', () => {
        const {rows, flat} = buildPublicationTree([item(`${PAGE}/main/a`), item(`${PAGE}/main/b`)], []);
        const top = rows[0];
        const selection = new Set([flat[0].id]);

        expect(top.isSynthetic).toBe(true);
        expect(rowCheckboxState(asRow(top), selection))
            .toEqual({checked: false, indeterminate: true, disabled: false});
        expect(rowCheckboxState(asRow(top), getDefaultSelection(flat)))
            .toEqual({checked: true, indeterminate: false, disabled: false});
    });
});
