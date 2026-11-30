import React from 'react';
import PropTypes from 'prop-types';
import {useTranslation} from 'react-i18next';
import {Button, Modal, ModalBody, ModalFooter, ModalHeader, Typography} from '@jahia/moonstone';
import {summarizeBulkResult} from '../bulkResult';
import styles from '../BulkDialog.scss';

const prefix = 'jcontent:label.contentManager.bulkActions.result';
const COUNTS = ['saved', 'unchanged', 'ignored', 'failed', 'notProcessed'];
// A line the report only shows when it counts something.
const OPTIONAL_COUNTS = ['ignored', 'notProcessed'];

const Items = ({title, explanation, items, role, unknownReason}) => (
    <div className={styles.section}>
        <Typography variant="caption" weight="bold">{title}</Typography>
        {explanation && <Typography variant="caption" data-sel-role={`bulk-result-${role}-explanation`}>{explanation}</Typography>}
        <ul className={styles.failures} data-sel-role={`bulk-result-${role}s`}>
            {items.map(item => (
                <li key={item.path} className={styles.failure} title={item.path} data-sel-role={`bulk-result-${role}`}>
                    <Typography weight="bold" data-sel-role={`bulk-result-${role}-name`}>
                        {item.name || item.path}
                    </Typography>
                    <Typography variant="caption" data-sel-role={`bulk-result-${role}-reason`}>
                        {item.reason || unknownReason}
                    </Typography>
                </li>
            ))}
        </ul>
    </div>
);

Items.propTypes = {
    title: PropTypes.string.isRequired,
    explanation: PropTypes.string,
    items: PropTypes.array.isRequired,
    role: PropTypes.string.isRequired,
    unknownReason: PropTypes.string.isRequired
};

export const BulkResultDialog = ({isOpen, result, onClose}) => {
    const {t} = useTranslation('jcontent');
    const summary = summarizeBulkResult(result);
    const failed = Array.isArray(result.failed) ? result.failed : [];
    const ignored = Array.isArray(result.ignored) ? result.ignored : [];
    const counts = COUNTS.filter(key => !OPTIONAL_COUNTS.includes(key) || summary[key] > 0);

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
                    {ignored.length > 0 && (
                        <Items title={t(`${prefix}.ignoredItems`)}
                               explanation={t(`${prefix}.ignoredExplanation`)}
                               items={ignored}
                               role="ignored-item"
                               unknownReason={t(`${prefix}.unknownReason`)}/>
                    )}
                    {failed.length > 0 && (
                        <Items title={t(`${prefix}.failedItems`)} items={failed} role="failure" unknownReason={t(`${prefix}.unknownReason`)}/>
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
        ignored: PropTypes.array,
        failed: PropTypes.array,
        notProcessed: PropTypes.oneOfType([PropTypes.array, PropTypes.number])
    }).isRequired,
    onClose: PropTypes.func.isRequired
};
