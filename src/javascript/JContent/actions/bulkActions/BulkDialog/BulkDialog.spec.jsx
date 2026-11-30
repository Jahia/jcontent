import React from 'react';
import {act} from 'react-dom/test-utils';
import {mount} from '@jahia/test-framework';
import {triggerRefetchAll} from '~/JContent/JContent.refetches';
import {BulkDialog} from './BulkDialog';

const mockNotify = jest.fn();

jest.mock('../notifyBulkResult', () => ({
    useNotifyBulkResult: () => mockNotify
}));

jest.mock('~/JContent/JContent.refetches', () => ({
    triggerRefetchAll: jest.fn()
}));

const paths = count => Array.from({length: count}, (_, index) => `/sites/test/contents/item${index}`);
const role = (wrapper, name) => wrapper.find(`[data-sel-role="${name}"]`).hostNodes();

const render = props => mount(
    <BulkDialog isOpen
                isApplicable
                title="Title"
                paths={paths(3)}
                dialogRole="bulk-test-dialog"
                rolePrefix="bulk-test"
                run={jest.fn()}
                onClose={jest.fn()}
                {...props}
    >
        <div data-sel-role="bulk-test-form"/>
    </BulkDialog>
);

describe('BulkDialog', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    afterEach(() => {
        delete window.contextJsParameters;
    });

    it('should show the form and its button for a selection within the limit', () => {
        const wrapper = render();
        expect(role(wrapper, 'bulk-test-form').length).toEqual(1);
        expect(role(wrapper, 'bulk-test-apply').length).toEqual(1);
        expect(role(wrapper, 'bulk-over-limit').length).toEqual(0);
    });

    it('should show a message in place of the form and its button for a selection over the limit', () => {
        window.contextJsParameters = {config: {jcontent: {bulkActionsMaxItems: '2'}}};
        const wrapper = render();
        expect(role(wrapper, 'bulk-over-limit').length).toEqual(1);
        expect(role(wrapper, 'bulk-test-form').length).toEqual(0);
        expect(role(wrapper, 'bulk-test-apply').length).toEqual(0);
    });

    it('should refuse more than 1000 items by default', () => {
        expect(role(render({paths: paths(1000)}), 'bulk-test-apply').length).toEqual(1);
        expect(role(render({paths: paths(1001)}), 'bulk-test-apply').length).toEqual(0);
    });

    it('should show the progress of the run, stop it on request, then report its result', async () => {
        let finish;
        const run = jest.fn(() => new Promise(resolve => {
            finish = resolve;
        }));
        const onClose = jest.fn();
        const wrapper = render({run, onClose});

        role(wrapper, 'bulk-test-apply').simulate('click');
        wrapper.update();
        const {signal, onProgress} = run.mock.calls[0][0];
        expect(role(wrapper, 'bulk-test-form').length).toEqual(0);
        expect(role(wrapper, 'bulk-test-apply').length).toEqual(0);

        act(() => onProgress({done: 2, total: 3}));
        wrapper.update();
        expect(wrapper.find('progress').props()).toMatchObject({value: 2, max: 3});

        expect(signal.aborted).toBe(false);
        role(wrapper, 'bulk-stop').simulate('click');
        expect(signal.aborted).toBe(true);
        expect(onClose).not.toHaveBeenCalled();

        const result = {saved: paths(2), failed: [], notProcessed: paths(3).slice(2)};
        await act(async () => finish(result));
        expect(triggerRefetchAll).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(mockNotify).toHaveBeenCalledWith(result);
    });

    it('should show the error of a run that throws and give the form back', async () => {
        const run = jest.fn(() => Promise.reject(new Error('network')));
        const onClose = jest.fn();
        const wrapper = render({run, onClose});

        await act(async () => {
            role(wrapper, 'bulk-test-apply').simulate('click');
        });
        wrapper.update();
        expect(role(wrapper, 'bulk-test-error').text()).toEqual('network');
        expect(role(wrapper, 'bulk-test-form').length).toEqual(1);
        expect(onClose).not.toHaveBeenCalled();
        expect(mockNotify).not.toHaveBeenCalled();
    });
});
