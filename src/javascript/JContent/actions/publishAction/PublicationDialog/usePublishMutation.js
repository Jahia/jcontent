import {useApolloClient, useMutation} from '@apollo/client';
import {useNotifications} from '@jahia/react-material';
import {useTranslation} from 'react-i18next';
import {PublishMutation} from './publication.gql-queries';
import {triggerRefetchAll} from '~/JContent/JContent.refetches';

/**
 * Publishes the selected subset, then invalidates the cache the way the delete dialog does
 * (see Delete.jsx:154-161) so the content list and the status badges catch up.
 */
export const usePublishMutation = ({uuids, languages, allSubTree = false, onPublished}) => {
    const client = useApolloClient();
    const notificationContext = useNotifications();
    const {t} = useTranslation('jcontent');
    const [mutate, {loading}] = useMutation(PublishMutation);

    const publish = ({itemIds, name, paths}) => mutate({
        variables: {
            uuids,
            itemIds,
            languages,
            allSubTree,
            name: name || null
        }
    }).then(() => {
        (paths || []).forEach(path => client.cache.flushNodeEntryByPath(path));
        triggerRefetchAll();

        if (onPublished) {
            onPublished();
        }
    }).catch(() => {
        notificationContext.notify(t('jcontent:label.contentManager.publication.error'), ['closeButton']);
        (paths || []).forEach(path => client.cache.flushNodeEntryByPath(path));
        triggerRefetchAll();
    });

    return {publish, isPublishing: loading};
};
