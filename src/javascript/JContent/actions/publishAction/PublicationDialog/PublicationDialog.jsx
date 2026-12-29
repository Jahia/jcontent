import React from 'react';
import PropTypes from 'prop-types';
import {useTranslation} from 'react-i18next';
import {Dialog, DialogActions, DialogContent, DialogTitle} from '@material-ui/core';
import {Button, Input, Loader, Typography} from '@jahia/moonstone';
import {PublicationTable} from './PublicationTable';
import {PublicationSummary} from './PublicationSummary';
import {ContentSidePanel} from '~/JContent/ContentRoute/ContentLayout/ContentSidePanel';
import styles from './PublicationDialog.scss';

/**
 * Pure view. Every decision is made in PublicationDialog.container.jsx so this renders
 * from props alone and can be shallow-rendered without providers.
 */
/**
 * The dialog says publish or unpublish in several places. One helper rather than a ternary at
 * each, so a new string cannot be added to one mode and forgotten in the other.
 */
const labelFor = (isUnpublish, key) =>
    `jcontent:label.contentManager.publication.${isUnpublish ? 'unpublish' : 'publish'}Mode.${key}`;

export const PublicationDialog = ({
    isOpen,
    isLoading,
    isPublishing,
    hasError,
    rows,
    flat,
    openIds,
    selection,
    previewPath,
    previewNode,
    name,
    summary,
    isUnpublish,
    isPublishDisabled,
    onToggleOpen,
    onToggleRow,
    onToggleAll,
    onPreview,
    onPreviewClose,
    onNameChange,
    onPublish,
    onClose,
    onExited
}) => {
    const {t} = useTranslation('jcontent');
    const hasTable = !isLoading && !hasError && rows.length > 0;

    return (
        <Dialog
            fullWidth
            maxWidth="xl"
            open={isOpen}
            classes={{paper: styles.paper}}
            aria-labelledby="publication-dialog"
            data-sel-role="publication-dialog"
            onExited={onExited}
            onClose={onClose}
        >
            <DialogTitle>
                <Typography variant="heading">{t(labelFor(isUnpublish, 'title'))}</Typography>
            </DialogTitle>

            <DialogContent className={styles.content}>
                <div className={styles.main}>
                    {/* No name on an unpublication: nothing is scheduled, nothing is labelled. */}
                    {!isUnpublish && (
                        <div className={styles.field}>
                            <Typography variant="subheading" component="label" htmlFor="publication-name">
                                {t('jcontent:label.contentManager.publication.name')}
                            </Typography>
                            <Input
                                id="publication-name"
                                className={styles.nameInput}
                                value={name}
                                maxLength={120}
                                data-sel-role="publication-name"
                                onChange={event => onNameChange(event.target.value)}
                            />
                            <Typography variant="caption" className={styles.counter}>{`${name.length} / 120`}</Typography>
                        </div>
                    )}

                    {isLoading && <Loader size="big" data-sel-role="publication-loading"/>}

                    {!isLoading && hasError && (
                        <Typography data-sel-role="publication-error">
                            {t('jcontent:label.contentManager.publication.loadError')}
                        </Typography>
                    )}

                    {!isLoading && !hasError && rows.length === 0 && (
                        <Typography data-sel-role="publication-empty">
                            {t(labelFor(isUnpublish, 'nothing'))}
                        </Typography>
                    )}

                    {hasTable && (
                        <PublicationTable
                            rows={rows}
                            flat={flat}
                            openIds={openIds}
                            selection={selection}
                            previewPath={previewPath}
                            onToggleOpen={onToggleOpen}
                            onToggleRow={onToggleRow}
                            onToggleAll={onToggleAll}
                            onPreview={onPreview}
                        />
                    )}
                </div>

                {hasTable && (
                    <div className={styles.preview} data-sel-role="publication-preview" data-sel-path={previewPath || ''}>
                        {previewNode ? <ContentSidePanel node={previewNode} onClose={onPreviewClose}/> : (
                            <Typography variant="body" className={styles.previewEmpty} data-sel-role="publication-preview-empty">
                                {t('jcontent:label.contentManager.publication.previewHint')}
                            </Typography>
                        )}
                    </div>
                )}
            </DialogContent>

            <DialogActions className={styles.actions}>
                <PublicationSummary
                    summary={summary}
                    isUnpublish={isUnpublish}
                    isDisabled={isPublishDisabled}
                    isLoading={isLoading}
                />
                <Button
                    size="big"
                    variant="ghost"
                    data-sel-role="publication-cancel"
                    label={t('jcontent:label.cancel')}
                    onClick={onClose}
                />
                <Button
                    size="big"
                    color="accent"
                    data-sel-role="publication-publish"
                    isDisabled={isPublishDisabled || isPublishing}
                    label={t(labelFor(isUnpublish, 'confirm'))}
                    onClick={onPublish}
                />
            </DialogActions>
        </Dialog>
    );
};

PublicationDialog.propTypes = {
    isOpen: PropTypes.bool,
    isLoading: PropTypes.bool,
    isPublishing: PropTypes.bool,
    hasError: PropTypes.bool,
    rows: PropTypes.array.isRequired,
    flat: PropTypes.array.isRequired,
    openIds: PropTypes.array.isRequired,
    selection: PropTypes.instanceOf(Set).isRequired,
    // The path of the item shown in the side panel, and its node; both null when none is.
    previewPath: PropTypes.string,
    previewNode: PropTypes.object,
    name: PropTypes.string.isRequired,
    isUnpublish: PropTypes.bool,
    summary: PropTypes.shape({
        pages: PropTypes.number.isRequired,
        contents: PropTypes.number.isRequired,
        removals: PropTypes.number.isRequired,
        removalPages: PropTypes.number.isRequired,
        blocked: PropTypes.number.isRequired
    }).isRequired,
    isPublishDisabled: PropTypes.bool,
    onToggleOpen: PropTypes.func.isRequired,
    onToggleRow: PropTypes.func.isRequired,
    onToggleAll: PropTypes.func.isRequired,
    onPreview: PropTypes.func.isRequired,
    onPreviewClose: PropTypes.func.isRequired,
    onNameChange: PropTypes.func.isRequired,
    onPublish: PropTypes.func.isRequired,
    onClose: PropTypes.func.isRequired,
    onExited: PropTypes.func.isRequired
};
