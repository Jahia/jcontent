import {print} from 'graphql';
import {buildBulkDocument, bulkMutate, failedItems, queryInBatches} from './bulkMutate';

const items = count => Array.from({length: count}, (_, index) => ({path: `/sites/test/contents/item${index}`}));

const buildItem = (item, index) => ({
    declarations: [`$value${index}: String!`],
    variables: {[`value${index}`]: `value of ${item.path}`},
    selection: `mutateProperty(name: "title") { setValue(value: $value${index}) }`
});

describe('buildBulkDocument', () => {
    it('should alias one mutateNode per item and pass every variable', () => {
        const {document, variables} = buildBulkDocument({items: items(2), buildItem, sharedDeclarations: ['$language: String']});
        const printed = print(document);
        expect(printed).toContain('n0: mutateNode(pathOrId: $path0)');
        expect(printed).toContain('n1: mutateNode(pathOrId: $path1)');
        expect(printed).toContain('$language: String');
        expect(variables).toEqual({
            path0: '/sites/test/contents/item0',
            value0: 'value of /sites/test/contents/item0',
            path1: '/sites/test/contents/item1',
            value1: 'value of /sites/test/contents/item1'
        });
    });
});

describe('failedItems', () => {
    it('should map an error to the item of its alias', () => {
        const batch = items(3);
        expect(failedItems(batch, [{path: ['jcr', 'n1', 'mutateProperty'], message: 'denied'}]))
            .toEqual([{path: '/sites/test/contents/item1', reason: 'denied'}]);
    });

    it('should carry the name of the item', () => {
        const batch = [{path: '/a', name: 'Item A'}, {path: '/b', name: 'Item B'}];
        expect(failedItems(batch, [{path: ['jcr', 'n1', 'mutateProperty'], message: 'locked'}]))
            .toEqual([{path: '/b', name: 'Item B', reason: 'locked'}]);
    });

    it('should fail the whole batch for an error without an alias', () => {
        expect(failedItems(items(2), [{message: 'broken'}]).map(failure => failure.path))
            .toEqual(['/sites/test/contents/item0', '/sites/test/contents/item1']);
    });

    it('should report nothing without errors', () => {
        expect(failedItems(items(2), undefined)).toEqual([]);
    });
});

describe('bulkMutate', () => {
    it('should send one request per batch and report the saved and failed items', async () => {
        const client = {
            mutate: jest.fn()
                .mockResolvedValueOnce({errors: [{path: ['jcr', 'n0'], message: 'denied'}]})
                .mockResolvedValueOnce({})
        };
        const result = await bulkMutate({client, items: items(3), buildItem, batchSize: 2});
        expect(client.mutate).toHaveBeenCalledTimes(2);
        expect(client.mutate.mock.calls[0][0].errorPolicy).toEqual('all');
        expect(result.failed).toEqual([{path: '/sites/test/contents/item0', reason: 'denied'}]);
        expect(result.saved).toEqual(['/sites/test/contents/item1', '/sites/test/contents/item2']);
        expect(result.notProcessed).toEqual([]);
    });

    it('should map an error to its item in a later batch', async () => {
        const client = {
            mutate: jest.fn()
                .mockResolvedValueOnce({})
                .mockResolvedValueOnce({errors: [{path: ['jcr', 'n1'], message: 'locked'}]})
        };
        const result = await bulkMutate({client, items: items(4), buildItem, batchSize: 2});
        expect(result.failed).toEqual([{path: '/sites/test/contents/item3', reason: 'locked'}]);
        expect(result.saved).toEqual(['/sites/test/contents/item0', '/sites/test/contents/item1', '/sites/test/contents/item2']);
    });

    it('should report the progress before the first batch and after each batch', async () => {
        const client = {mutate: jest.fn().mockResolvedValue({})};
        const onProgress = jest.fn();
        await bulkMutate({client, items: items(5), buildItem, batchSize: 2, onProgress});
        expect(onProgress.mock.calls.map(([progress]) => progress)).toEqual([
            {done: 0, total: 5},
            {done: 2, total: 5},
            {done: 4, total: 5},
            {done: 5, total: 5}
        ]);
    });

    it('should stop before the next batch when cancelled and report the items it did not process', async () => {
        const controller = new AbortController();
        const client = {
            mutate: jest.fn()
                .mockImplementationOnce(async () => {
                    // Cancelled while the first batch runs: this batch still completes.
                    controller.abort();
                    return {errors: [{path: ['jcr', 'n1'], message: 'denied'}]};
                })
                .mockResolvedValue({})
        };
        const onProgress = jest.fn();
        const result = await bulkMutate({client, items: items(5), buildItem, batchSize: 2, onProgress, signal: controller.signal});
        expect(client.mutate).toHaveBeenCalledTimes(1);
        expect(result.saved).toEqual(['/sites/test/contents/item0']);
        expect(result.failed).toEqual([{path: '/sites/test/contents/item1', reason: 'denied'}]);
        expect(result.notProcessed).toEqual(['/sites/test/contents/item2', '/sites/test/contents/item3', '/sites/test/contents/item4']);
        expect(onProgress).toHaveBeenLastCalledWith({done: 2, total: 5});
    });

    it('should process nothing when cancelled before the first batch', async () => {
        const controller = new AbortController();
        controller.abort();
        const client = {mutate: jest.fn()};
        const result = await bulkMutate({client, items: items(3), buildItem, batchSize: 2, signal: controller.signal});
        expect(client.mutate).not.toHaveBeenCalled();
        expect(result).toEqual({saved: [], failed: [], notProcessed: items(3).map(item => item.path)});
    });

    it('should continue after a batch that throws', async () => {
        const client = {
            mutate: jest.fn()
                .mockRejectedValueOnce(new Error('network'))
                .mockResolvedValueOnce({})
        };
        const result = await bulkMutate({client, items: items(3), buildItem, batchSize: 2});
        expect(result.failed.map(failure => failure.path)).toEqual(['/sites/test/contents/item0', '/sites/test/contents/item1']);
        expect(result.saved).toEqual(['/sites/test/contents/item2']);
    });
});

describe('queryInBatches', () => {
    const paths = items(5).map(item => item.path);
    const answer = ({variables}) => Promise.resolve({data: {jcr: {nodesByPath: variables.paths.map(path => ({path}))}}});

    it('should read the paths one batch at a time and return every node', async () => {
        const client = {query: jest.fn(answer)};
        const nodes = await queryInBatches({client, query: 'QUERY', paths, variables: {property: 'j:tagList'}, batchSize: 2});
        expect(client.query.mock.calls.map(([options]) => options.variables.paths.length)).toEqual([2, 2, 1]);
        expect(client.query.mock.calls[0][0]).toEqual({query: 'QUERY', variables: {property: 'j:tagList', paths: paths.slice(0, 2)}, fetchPolicy: 'network-only'});
        expect(nodes.map(node => node.path)).toEqual(paths);
    });

    it('should not start a request once cancelled', async () => {
        const controller = new AbortController();
        const client = {
            query: jest.fn(options => {
                controller.abort();
                return answer(options);
            })
        };
        const nodes = await queryInBatches({client, query: 'QUERY', paths, batchSize: 2, signal: controller.signal});
        expect(client.query).toHaveBeenCalledTimes(1);
        expect(nodes.length).toEqual(2);
    });
});
