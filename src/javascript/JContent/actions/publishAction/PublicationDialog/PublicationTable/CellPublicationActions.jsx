import React from 'react';
import PropTypes from 'prop-types';
import {TableBodyCell} from '@jahia/moonstone';
import {DisplayAction} from '@jahia/ui-extender';
import {ButtonRendererNoLabel} from '~/utils/getButtonRenderer';
import {hasRowActions} from '../publicationTree';

/**
 * Preview and Compare for one row, in a three-dots menu.
 *
 * Both are jContent's own registered actions, reused rather than reimplemented: each opens in a
 * new browser tab and each already knows which nodes it applies to. The legacy grid decided
 * that positionally instead - Review Content on every row whatever its type, Compare on the
 * first row of each group, comparing that group's ROOT rather than the row the button sat on.
 *
 * The menu button itself is gated on data the dialog already holds, so showing it costs no
 * extra query; the actions re-check their own conditions when the menu opens.
 */
export const CellPublicationActions = ({row, cell, column}) => (
    <TableBodyCell key={row.id + column.id}
                   {...cell.getCellProps()}
                   width={column.width}
                   data-cm-role="table-content-list-cell-actions"
                   onClick={e => e.stopPropagation()}
    >
        {hasRowActions(row.original) && (
            <DisplayAction
                actionKey="publicationRowActionsMenu"
                path={row.original.nodePath}
                render={ButtonRendererNoLabel}
                buttonProps={{variant: 'ghost', size: 'default'}}
            />
        )}
    </TableBodyCell>
);

CellPublicationActions.propTypes = {
    row: PropTypes.object,
    cell: PropTypes.object,
    column: PropTypes.object
};
