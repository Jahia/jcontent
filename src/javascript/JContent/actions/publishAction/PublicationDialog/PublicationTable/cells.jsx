import React from 'react';
import PropTypes from 'prop-types';
import {shallowEqual, useSelector} from 'react-redux';
import {Checkbox, TableBodyCell, Typography} from '@jahia/moonstone';
import {formatDatetime} from 'date-formatter';
import {getDefaultLocale} from '~/JContent/JContent.utils';

/**
 * The one cell that cannot be reused from the content table: `CellSelection` always
 * renders an enabled checkbox and has no affordance for a row that must stay selected.
 */
export const CellPublicationSelection = ({row, cell, column}) => (
    <TableBodyCell key={row.id + column.id}
                   {...cell.getCellProps()}
                   width={column.width}
                   data-cm-role={`table-content-list-cell-${column.id}`}
                   onClick={e => e.stopPropagation()}
    >
        <Checkbox data-sel-role={`select-${row.original.id}`} {...row.getToggleRowSelectedProps()}/>
    </TableBodyCell>
);

CellPublicationSelection.propTypes = {
    row: PropTypes.object,
    cell: PropTypes.object,
    column: PropTypes.object
};

/**
 * Dates without the row-action buttons and the browser selection lookup that
 * `CellLastModified` carries — neither belongs inside a dialog.
 */
export const CellDate = ({row, value, cell, column}) => {
    const uilang = useSelector(state => ({uilang: state.uilang}), shallowEqual).uilang;

    return (
        <TableBodyCell key={row.id + column.id}
                       {...cell.getCellProps()}
                       width={column.width}
                       data-cm-role={`table-content-list-cell-${column.id}`}
        >
            <Typography component="time">
                {value ? formatDatetime(value, {locale: getDefaultLocale(uilang)}) : '-'}
            </Typography>
        </TableBodyCell>
    );
};

CellDate.propTypes = {
    row: PropTypes.object,
    value: PropTypes.string,
    cell: PropTypes.object,
    column: PropTypes.object
};
