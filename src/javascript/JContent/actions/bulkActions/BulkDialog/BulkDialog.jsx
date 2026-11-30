import React, {useRef, useState} from 'react';
import PropTypes from 'prop-types';
import {useTranslation} from 'react-i18next';
import {Button, Modal, ModalBody, ModalFooter, ModalHeader, Typography} from '@jahia/moonstone';
import {triggerRefetchAll} from '~/JContent/JContent.refetches';
import {getBulkActionsMaxItems, isOverBulkActionsLimit} from '../bulkLimit';
import {useNotifyBulkResult} from '../notifyBulkResult';
import styles from '../BulkDialog.scss';

const prefix = 'jcontent:label.contentManager.bulkActions';

/**
 * The frame of every bulk write: it refuses a selection over the limit, shows the progress of the
 * run with a button to stop it, and reports the result.
 *
 * `run({signal, onProgress})` does the write and resolves with a BulkResult. It passes `signal` and
 * `onProgress` to bulkMutate; `onProgress` takes `{done, total}`, in items.
 * `onDone(result)` is called once the dialog is closed and the result reported.
 */
export const BulkDialog = ({isOpen, title, paths, dialogRole, rolePrefix, isApplicable, run, onDone, onClose, children}) => {
    const {t} = useTranslation('jcontent');
    const notify = useNotifyBulkResult();
    const [progress, setProgress] = useState(null);
    const [isStopping, setIsStopping] = useState(false);
    const [error, setError] = useState(null);
    const controller = useRef(null);
    const max = getBulkActionsMaxItems();
    const isOverLimit = isOverBulkActionsLimit(paths.length, max);
    const isRunning = progress !== null;

    const apply = async () => {
        controller.current = new AbortController();
        setProgress({done: 0, total: paths.length});
        setIsStopping(false);
        setError(null);
        try {
            const result = await run({signal: controller.current.signal, onProgress: setProgress});
            triggerRefetchAll();
            onClose();
            notify(result);
            onDone?.(result);
        } catch (e) {
            setError(e?.message || t(`${prefix}.failed`));
        } finally {
            setProgress(null);
        }
    };

    const stop = () => {
        controller.current?.abort();
        setIsStopping(true);
    };

    const renderBody = () => {
        if (isOverLimit) {
            return (
                <Typography className={styles.warning} data-sel-role="bulk-over-limit">
                    {t(`${prefix}.overLimit`, {count: paths.length, max})}
                </Typography>
            );
        }

        if (isRunning) {
            return (
                <div className={styles.section} data-sel-role="bulk-progress">
                    <progress className={styles.control} value={progress.done} max={progress.total}/>
                    <Typography variant="caption">
                        {t(`${prefix}.${isStopping ? 'stopping' : 'progress'}`, progress)}
                    </Typography>
                </div>
            );
        }

        return (
            <>
                {children}
                {error && <Typography variant="caption" className={styles.error} data-sel-role={`${rolePrefix}-error`}>{error}</Typography>}
            </>
        );
    };

    // A run cannot be closed away: only its Stop button ends it, between two batches.
    return (
        <Modal isOpen={isOpen} size="medium" data-sel-role={dialogRole} onOpenChange={open => !open && !isRunning && onClose()}>
            <>
                <ModalHeader title={title}/>
                <ModalBody>
                    <Typography variant="caption">{t(`${prefix}.count`, {count: paths.length})}</Typography>
                    {renderBody()}
                </ModalBody>
                <ModalFooter>
                    {isRunning ? (
                        <Button size="big" label={t(`${prefix}.stop`)} isDisabled={isStopping} data-sel-role="bulk-stop" onClick={stop}/>
                    ) : (
                        <>
                            <Button size="big" variant="ghost" label={t(`${prefix}.cancel`)} onClick={onClose}/>
                            {!isOverLimit && (
                                <Button size="big"
                                        color="accent"
                                        label={t(`${prefix}.apply`)}
                                        isDisabled={!isApplicable}
                                        data-sel-role={`${rolePrefix}-apply`}
                                        onClick={apply}
                                />
                            )}
                        </>
                    )}
                </ModalFooter>
            </>
        </Modal>
    );
};

BulkDialog.propTypes = {
    isOpen: PropTypes.bool.isRequired,
    title: PropTypes.string.isRequired,
    paths: PropTypes.arrayOf(PropTypes.string).isRequired,
    dialogRole: PropTypes.string.isRequired,
    rolePrefix: PropTypes.string.isRequired,
    isApplicable: PropTypes.bool.isRequired,
    run: PropTypes.func.isRequired,
    onDone: PropTypes.func,
    onClose: PropTypes.func.isRequired,
    children: PropTypes.node
};
