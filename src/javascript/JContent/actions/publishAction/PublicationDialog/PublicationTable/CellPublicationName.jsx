import React from 'react';
import PropTypes from 'prop-types';
import {useTranslation} from 'react-i18next';
import {TableBodyCell, Typography} from '@jahia/moonstone';
import {isMarkedForDeletion} from '~/JContent/JContent.utils';
import {NodeIcon} from '~/utils';
import contentTableClasses from '~/JContent/ContentRoute/ContentLayout/ContentTable/reactTable/components/cells/Cells.scss';
import clsx from 'clsx';
import styles from './PublicationTable.scss';

/**
 * `CellName` with one addition: a row core pulled in because something points at it says so.
 *
 * Without it the tree is ambiguous — a realtor nested under an agency reads as if it were
 * stored there, when in fact it lives elsewhere and is only being published because that
 * agency names it.
 *
 * The same cell carries the other thing a row can be: on its way out of live. Both are said
 * here rather than in a column of their own, next to the name they qualify.
 */
export const CellPublicationName = ({value, cell, column, row}) => {
    const {t} = useTranslation('jcontent');
    const node = row.original;

    return (
        <TableBodyCell key={row.id + column.id}
                       ref={row.ref}
                       isExpandableColumn
                       isScrollable
                       className={clsx(
                           contentTableClasses.cellName,
                           // Struck through for anything that will not survive this
                           // publication: the node marked for deletion, and the row that is
                           // already gone from the default workspace.
                           {[contentTableClasses.deleted]:
                               isMarkedForDeletion(node) || node.isLeavingLive || node.blockedReason === 'deleted'}
                       )}
                       width={column.width}
                       {...cell.getCellProps()}
                       row={row}
                       iconStart={<NodeIcon node={node} className={contentTableClasses.icon}/>}
                       cell={cell}
                       data-cm-role={`table-content-list-cell-${column.id}`}
        >
            {value}
            {node.isReference && (
                <Typography isItalic
                            component="span"
                            className={styles.referenceMarker}
                            data-sel-role="publication-reference-marker"
                >
                    {t('jcontent:label.contentManager.publication.reference')}
                </Typography>
            )}
            {node.isLeavingLive && (
                <Typography isItalic
                            component="span"
                            className={styles.removalMarker}
                            data-sel-role="publication-removal-marker"
                >
                    {t('jcontent:label.contentManager.publication.removedFromLive')}
                </Typography>
            )}
        </TableBodyCell>
    );
};

CellPublicationName.propTypes = {
    value: PropTypes.string,
    cell: PropTypes.object,
    column: PropTypes.object,
    row: PropTypes.object
};
