import {summarizeBulkResult} from './bulkResult';

describe('summarizeBulkResult', () => {
    it('should count the items of each outcome', () => {
        expect(summarizeBulkResult({
            saved: ['/a', '/b'],
            unchanged: ['/c'],
            failed: [{path: '/d', reason: 'locked'}],
            notProcessed: ['/e', '/f', '/g']
        })).toEqual({saved: 2, unchanged: 1, ignored: 0, failed: 1, notProcessed: 3, isQuiet: false});
    });

    it('should be quiet when nothing failed and nothing was left out, unchanged items included', () => {
        expect(summarizeBulkResult({saved: ['/a'], unchanged: ['/b'], failed: []}))
            .toEqual({saved: 1, unchanged: 1, ignored: 0, failed: 0, notProcessed: 0, isQuiet: true});
        expect(summarizeBulkResult({saved: [], unchanged: ['/a', '/b']}).isQuiet).toBe(true);
    });

    it('should not be quiet for a stopped run without failure', () => {
        expect(summarizeBulkResult({saved: ['/a'], failed: [], notProcessed: ['/b']}).isQuiet).toBe(false);
    });

    it('should accept counts in place of paths', () => {
        expect(summarizeBulkResult({saved: 40, unchanged: 2, failed: [{path: '/a', reason: 'denied'}], notProcessed: 0}))
            .toEqual({saved: 40, unchanged: 2, ignored: 0, failed: 1, notProcessed: 0, isQuiet: false});
    });

    it('should not be quiet when a locked item was ignored', () => {
        const summary = summarizeBulkResult({saved: ['/a'], ignored: [{path: '/b', reason: 'The item is locked.'}], failed: []});
        expect(summary.ignored).toEqual(1);
        expect(summary.isQuiet).toBe(false);
    });
});
