import React from 'react';
import PropTypes from 'prop-types';
import {useTranslation} from 'react-i18next';
import {Typography, Warning} from '@jahia/moonstone';
import styles from './PublicationDialog.scss';

const LABEL = 'jcontent:label.contentManager.publication';

/**
 * What the button is about to do, in words.
 *
 * Three lines rather than the legacy screen's one, because its figures did not reconcile with
 * what was on screen: it iterated a fixed list of six statuses, so a CONFLICT or LIVE_ONLY row
 * sat in the grid contributing to no line at all.
 *
 * Here every selected item lands in exactly one of pages / contents / removals, and the rows
 * that cannot go live are counted separately - which is what explains why the list is longer
 * than the count.
 */
export const PublicationSummary = ({summary, isUnpublish, isDisabled, isLoading}) => {
    const {t} = useTranslation('jcontent');
    const nothing = t(`${LABEL}.${isUnpublish ? 'unpublish' : 'publish'}Mode.nothing`);
    const hasNothing = isDisabled && !isLoading;

    return (
        <div className={styles.summary}>
            {/*
              * Unpublishing removes everything it acts on, so the removal line below IS the
              * summary; a count of pages and content items would read as if they were being
              * added rather than taken away.
              */}
            {(!isUnpublish || hasNothing) && (
                <Typography data-sel-role="publication-summary">
                    {hasNothing ?
                        nothing :
                        t(`${LABEL}.summary`, {
                            pages: t(`${LABEL}.summaryPages`, {count: summary.pages}),
                            contents: t(`${LABEL}.summaryContents`, {count: summary.contents})
                        })}
                </Typography>
            )}

            {/*
              * Removals get a line of their own, with words rather than the legacy screen's red
              * digits: colour alone said nothing to a screen reader, and the threshold was a
              * bare "> 10" that hid every smaller deletion. Anything leaving live is worth a
              * second look, so this shows from one.
              */}
            {summary.removals > 0 && (
                <Typography className={styles.removals} data-sel-role="publication-removals">
                    <Warning size="small"/>
                    {summary.removalPages > 0 ?
                        t(`${LABEL}.removalsIncludingPages`, {
                            removals: t(`${LABEL}.removals`, {count: summary.removals}),
                            pages: t(`${LABEL}.summaryPages`, {count: summary.removalPages})
                        }) :
                        t(`${LABEL}.removals`, {count: summary.removals})}
                </Typography>
            )}

            {summary.blocked > 0 && (
                <Typography className={styles.blockedCount} data-sel-role="publication-blocked-count">
                    {t(`${LABEL}.blockedCount`, {count: summary.blocked})}
                </Typography>
            )}
        </div>
    );
};

PublicationSummary.propTypes = {
    isUnpublish: PropTypes.bool,
    isDisabled: PropTypes.bool,
    isLoading: PropTypes.bool,
    summary: PropTypes.shape({
        pages: PropTypes.number.isRequired,
        contents: PropTypes.number.isRequired,
        removals: PropTypes.number.isRequired,
        removalPages: PropTypes.number.isRequired,
        blocked: PropTypes.number.isRequired
    }).isRequired
};
