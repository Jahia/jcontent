import React from 'react';
import PropTypes from 'prop-types';
import {useTranslation} from 'react-i18next';
import {Button, Modal, ModalBody, ModalFooter, ModalHeader, Typography} from '@jahia/moonstone';
import {summarizeBulkResult} from '../bulkResult';
import styles from '../BulkDialog.scss';

const prefix = 'jcontent:label.contentManager.bulkActions.result';
const COUNTS = ['saved', 'unchanged', 'failed', 'notProcessed'];

export const BulkResultDialog = ({isOpen, result, onClose}) => {
    const {t} = useTranslation('jcontent');
    const summary = summarizeBulkResult(result);
    const failed = Array.isArray(result.failed) ? result.failed : [];
    // A run that was not stopped has no use for a "not processed" line.
    const counts = COUNTS.filter(key => key !== 'notProcessed' || summary.notProcessed > 0);

    return (
        <Modal isOpen={isOpen} size="medium" data-sel-role="bulk-result-dialog" onOpenChange={open => !open && onClose()}>
            <>
                <ModalHeader title={t(`${prefix}.title`)}/>
                <ModalBody>
                    <ul className={styles.counts}>
                        {counts.map(key => (
                            <li key={key} data-sel-role={`bulk-result-${key}`}>
                                <Typography>{t(`${prefix}.${key}`, {count: summary[key]})}</Typography>
                            </li>
                        ))}
                    </ul>
                    {failed.length > 0 && (
                        <div className={styles.section}>
                            <Typography variant="caption" weight="bold">{t(`${prefix}.failedItems`)}</Typography>
                            <ul className={styles.failures} data-sel-role="bulk-result-failures">
                                {failed.map(item => (
                                    <li key={item.path} className={styles.failure} title={item.path} data-sel-role="bulk-result-failure">
                                        <Typography weight="bold" data-sel-role="bulk-result-failure-name">
                                            {item.name || item.path}
                                        </Typography>
                                        <Typography variant="caption" data-sel-role="bulk-result-failure-reason">
                                            {item.reason || t(`${prefix}.unknownReason`)}
                                        </Typography>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </ModalBody>
                <ModalFooter>
                    <Button size="big" color="accent" label={t(`${prefix}.close`)} data-sel-role="bulk-result-close" onClick={onClose}/>
                </ModalFooter>
            </>
        </Modal>
    );
};

BulkResultDialog.propTypes = {
    isOpen: PropTypes.bool.isRequired,
    result: PropTypes.shape({
        saved: PropTypes.oneOfType([PropTypes.array, PropTypes.number]),
        unchanged: PropTypes.oneOfType([PropTypes.array, PropTypes.number]),
        failed: PropTypes.array,
        notProcessed: PropTypes.oneOfType([PropTypes.array, PropTypes.number])
    }).isRequired,
    onClose: PropTypes.func.isRequired
};
