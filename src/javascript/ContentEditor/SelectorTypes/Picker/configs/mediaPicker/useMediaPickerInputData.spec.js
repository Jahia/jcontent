import {useMediaPickerInputData} from './useMediaPickerInputData';
import {setQueryResponseMock} from '@apollo/client';
import {useContentEditorContext} from '~/ContentEditor/contexts';

jest.mock('@apollo/client', () => {
    let queryresponsemock;
    return {
        useQuery: () => queryresponsemock,
        setQueryResponseMock: r => {
            queryresponsemock = r;
        }
    };
});

jest.mock('~/ContentEditor/contexts/ContentEditor/ContentEditor.context');

describe('useMediaPickerInputData', () => {
    let contentEditorContext;
    beforeEach(() => {
        contentEditorContext = {
            lang: 'fr'
        };
        useContentEditorContext.mockReturnValue(contentEditorContext);
    });

    window.contextJsParameters = {
        contextPath: 'localContextPath'
    };

    it('should return no data, no error when loading', () => {
        setQueryResponseMock({loading: true});
        expect(useMediaPickerInputData('uuid', {lang: 'fr'})).toEqual({loading: true, notFound: false});
    });

    it('should return no data when there is no uuid given', () => {
        setQueryResponseMock({loading: false, data: {}});
        expect(useMediaPickerInputData('', {lang: 'fr'})).toEqual({loading: false, notFound: false});
    });

    it('should return error when there is error', () => {
        setQueryResponseMock({loading: false, error: 'oops'});
        expect(useMediaPickerInputData('uuid', {lang: 'fr'})).toEqual({loading: false, error: 'oops', notFound: false});
    });

    it('should return not found when the resource has been removed', () => {
        setQueryResponseMock({loading: false, data: {jcr: {result: []}}, error: undefined});
        expect(useMediaPickerInputData('uuid', {lang: 'fr'})).toEqual({loading: false, error: undefined, notFound: true});
    });

    it('should adapt data when graphql return some data', () => {
        setQueryResponseMock({loading: false, data: {
            jcr: {
                result: [{
                    uuid: 'this-is-uuid',
                    height: {value: '1080'},
                    width: {value: '1920'},
                    lastModified: {value: 'tomorrow'},
                    displayName: 'a cake',
                    name: 'cake',
                    path: 'placeholder.jpg',
                    content: {
                        mimeType: {value: 'image/jpeg'},
                        data: {size: 1000000}
                    },
                    thumbnailUrl: 'placeholder.jpg?t=thumbnail2'
                }]
            }
        }});

        expect(useMediaPickerInputData('this-is-uuid', {lang: 'fr'})).toEqual({
            loading: false,
            error: undefined,
            fieldData: [{
                uuid: 'this-is-uuid',
                info: '1920 x 1080 - 976.56 KB',
                type: 'image/jpeg',
                displayName: 'a cake',
                name: 'cake',
                path: 'placeholder.jpg',
                thumbnail: 'placeholder.jpg?t=thumbnail2',
                icon: {mimeType: 'image/jpeg'}
            }]
        });
    });

    it('should give the mime type of the icon when the media has no thumbnail', () => {
        setQueryResponseMock({loading: false, data: {
            jcr: {
                result: [{
                    uuid: 'this-is-uuid',
                    lastModified: {value: 'tomorrow'},
                    displayName: 'a guide',
                    name: 'guide.pdf',
                    path: '/sites/a/files/guide.pdf',
                    content: {
                        mimeType: {value: 'application/pdf'},
                        data: {size: 1024}
                    }
                }]
            }
        }});

        const [item] = useMediaPickerInputData('this-is-uuid', {lang: 'fr'}).fieldData;

        expect(item.thumbnail).toBeUndefined();
        expect(item.icon).toEqual({mimeType: 'application/pdf'});
    });
});
