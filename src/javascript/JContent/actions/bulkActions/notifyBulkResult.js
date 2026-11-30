import {useContext} from 'react';
import {useTranslation} from 'react-i18next';
import {ComponentRendererContext} from '@jahia/ui-extender';
import {useNotifications} from '@jahia/react-material';
import {summarizeBulkResult} from './bulkResult';
import {BulkResultDialog} from './BulkResultDialog/BulkResultDialog';

const DIALOG_KEY = 'bulkResultDialog';

/**
 * Tells the editor what a bulk action did. A run where no item was ignored, none failed and none was
 * left out gets a notification with the saved and unchanged counts; any other run opens a dialog that
 * lists the ignored and the failed items, and the reason of each.
 *
 * @param {import('./bulkResult').BulkResult} result
 */
export const notifyBulkResult = ({notificationContext, componentRenderer, t, result}) => {
    const {saved, unchanged, isQuiet} = summarizeBulkResult(result);

    if (isQuiet) {
        notificationContext.notify(t('jcontent:label.contentManager.bulkActions.result.summary', {saved, unchanged}), ['closeButton'], {autoHideDuration: 4000});
        return;
    }

    componentRenderer.render(DIALOG_KEY, BulkResultDialog, {isOpen: true, result, onClose: () => componentRenderer.destroy(DIALOG_KEY)});
};

/** @returns {function(import('./bulkResult').BulkResult): void} notifyBulkResult, bound to the contexts of the component */
export const useNotifyBulkResult = () => {
    const {t} = useTranslation('jcontent');
    const notificationContext = useNotifications();
    const componentRenderer = useContext(ComponentRendererContext);
    return result => notifyBulkResult({notificationContext, componentRenderer, t, result});
};
