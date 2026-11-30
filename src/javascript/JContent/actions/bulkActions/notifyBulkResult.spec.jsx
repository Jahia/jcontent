import React from 'react';
import {mount} from '@jahia/test-framework';
import {notifyBulkResult} from './notifyBulkResult';
import {BulkResultDialog} from './BulkResultDialog/BulkResultDialog';

jest.mock('@jahia/react-material', () => ({
    useNotifications: jest.fn()
}));

const t = (key, values) => `${key} ${JSON.stringify(values)}`;

const report = result => {
    const notificationContext = {notify: jest.fn()};
    const componentRenderer = {render: jest.fn(), destroy: jest.fn()};
    notifyBulkResult({notificationContext, componentRenderer, t, result});
    return {notificationContext, componentRenderer};
};

const partial = {
    saved: ['/sites/test/contents/a', '/sites/test/contents/b'],
    unchanged: ['/sites/test/contents/c'],
    failed: [
        {path: '/sites/test/contents/d', name: 'Item D', reason: 'The node is locked by root'},
        {path: '/sites/test/contents/e', reason: 'Access denied'},
        {path: '/sites/test/contents/f', name: 'Item F'}
    ]
};

describe('notifyBulkResult', () => {
    it('should only notify, with the saved and unchanged counts, when every item was saved', () => {
        const {notificationContext, componentRenderer} = report({saved: ['/a', '/b'], unchanged: ['/c'], failed: []});
        expect(componentRenderer.render).not.toHaveBeenCalled();
        expect(notificationContext.notify).toHaveBeenCalledTimes(1);
        expect(notificationContext.notify.mock.calls[0][0])
            .toEqual('jcontent:label.contentManager.bulkActions.result.summary {"saved":2,"unchanged":1}');
    });

    it('should open the result dialog when an item failed', () => {
        const {notificationContext, componentRenderer} = report(partial);
        expect(notificationContext.notify).not.toHaveBeenCalled();
        const [key, Dialog, props] = componentRenderer.render.mock.calls[0];
        expect(Dialog).toBe(BulkResultDialog);
        expect(props.result).toBe(partial);
        expect(props.isOpen).toBe(true);
        props.onClose();
        expect(componentRenderer.destroy).toHaveBeenCalledWith(key);
    });

    it('should open the result dialog when the run was stopped', () => {
        const {componentRenderer} = report({saved: ['/a'], failed: [], notProcessed: ['/b']});
        expect(componentRenderer.render).toHaveBeenCalledTimes(1);
    });
});

describe('BulkResultDialog', () => {
    const texts = (wrapper, role) => wrapper.find(`[data-sel-role="${role}"]`).hostNodes().map(node => node.text());

    it('should list each failed item with its name, or its path, and the reason of the server', () => {
        const wrapper = mount(<BulkResultDialog isOpen result={partial} onClose={jest.fn()}/>);
        expect(texts(wrapper, 'bulk-result-failure-name')).toEqual(['Item D', '/sites/test/contents/e', 'Item F']);
        expect(texts(wrapper, 'bulk-result-failure-reason')).toEqual([
            'The node is locked by root',
            'Access denied',
            'translated_jcontent:label.contentManager.bulkActions.result.unknownReason'
        ]);
    });

    it('should show the saved, unchanged and failed counts, and no line for a run that was not stopped', () => {
        const wrapper = mount(<BulkResultDialog isOpen result={partial} onClose={jest.fn()}/>);
        ['saved', 'unchanged', 'failed'].forEach(key => {
            expect(wrapper.find(`[data-sel-role="bulk-result-${key}"]`).hostNodes().length).toEqual(1);
        });
        expect(wrapper.find('[data-sel-role="bulk-result-notProcessed"]').hostNodes().length).toEqual(0);
    });

    it('should show the items that were not processed apart from the failed ones', () => {
        const wrapper = mount(<BulkResultDialog isOpen result={{saved: ['/a'], failed: [], notProcessed: ['/b', '/c']}} onClose={jest.fn()}/>);
        expect(wrapper.find('[data-sel-role="bulk-result-notProcessed"]').hostNodes().length).toEqual(1);
        expect(wrapper.find('[data-sel-role="bulk-result-failures"]').hostNodes().length).toEqual(0);
    });

    it('should close from its button', () => {
        const onClose = jest.fn();
        const wrapper = mount(<BulkResultDialog isOpen result={partial} onClose={onClose}/>);
        wrapper.find('[data-sel-role="bulk-result-close"]').hostNodes().simulate('click');
        expect(onClose).toHaveBeenCalledTimes(1);
    });
});
