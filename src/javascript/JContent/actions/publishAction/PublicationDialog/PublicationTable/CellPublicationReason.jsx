import React from 'react';
import PropTypes from 'prop-types';
import {useTranslation} from 'react-i18next';
import {TableBodyCell, Typography, Warning} from '@jahia/moonstone';
import styles from './PublicationTable.scss';

/**
 * Why a row in the list will not go live.
 *
 * The legacy screen answered this in a modal shown before the grid: it listed the offending
 * nodes, then removed them. The publisher saw the reason once, detached from the item, and
 * never again. Keeping it on the row means it is still there while they decide.
 */
export const CellPublicationReason = ({row, cell, column}) => {
    const {t} = useTranslation('jcontent');
    const reason = row.original.blockedReason;

    return (
        <TableBodyCell key={row.id + column.id}
                       {...cell.getCellProps()}
                       width={column.width}
                       data-cm-role={`table-content-list-cell-${column.id}`}
        >
            {reason && (
                <Typography className={styles.blockedReason}
                            title={t(`jcontent:label.contentManager.publication.blocked.${reason}`)}
                            data-sel-role={`publication-blocked-${reason}`}
                >
                    <Warning size="small" className={styles.blockedIcon}/>
                    <span className={styles.blockedLabel}>{t(`jcontent:label.contentManager.publication.blocked.${reason}`)}</span>
                </Typography>
            )}
        </TableBodyCell>
    );
};

CellPublicationReason.propTypes = {
    row: PropTypes.object,
    cell: PropTypes.object,
    column: PropTypes.object
};
