import React from 'react';
import PropTypes from 'prop-types';
import clsx from 'clsx';
import {useTable} from 'react-table';
import {Table, TableBody, TableRow} from '@jahia/moonstone';
import {
    Cell,
    Header,
    HeaderSelection,
    name,
    publicationStatus,
    status,
    useExpandedControlled
} from '~/JContent/ContentRoute/ContentLayout/ContentTable/reactTable';
import {CellPublicationName} from './CellPublicationName';
import {CellPublicationReason} from './CellPublicationReason';
import {CellPublicationActions} from './CellPublicationActions';
import {ContentListHeader} from '~/JContent/ContentRoute/ContentLayout/ContentTable/ContentListHeader';
import css from '~/JContent/ContentRoute/ContentLayout/ContentTable/ContentTable.scss';
import {useLocalRowSelection} from './plugins/useLocalRowSelection';
import {CellDate, CellPublicationSelection} from './cells';
import styles from './PublicationTable.scss';

const selectionColumn = {
    id: 'selection',
    sortable: false,
    Header: HeaderSelection,
    Cell: CellPublicationSelection,
    width: '56px'
};

const rowActions = {
    id: 'rowActions',
    sortable: false,
    Header: '',
    Cell: CellPublicationActions,
    width: '56px'
};

const blockedReason = {
    id: 'blockedReason',
    label: 'jcontent:label.contentManager.publication.columns.blockedReason',
    sortable: false,
    Header: Header,
    Cell: CellPublicationReason,
    width: '140px'
};

const lastPublication = {
    id: 'lastPublication',
    accessor: 'lastPublished.value',
    label: 'jcontent:label.contentManager.publication.columns.lastPublication',
    sortable: false,
    Header: Header,
    Cell: CellDate,
    width: '150px'
};

const lastModifiedOn = {
    id: 'lastModifiedOn',
    accessor: 'lastModified.value',
    label: 'jcontent:label.contentManager.publication.columns.lastModified',
    sortable: false,
    Header: Header,
    Cell: CellDate,
    width: '150px'
};

const modifiedBy = {
    id: 'modifiedBy',
    accessor: 'lastModifiedBy.value',
    label: 'jcontent:label.contentManager.publication.columns.modifiedBy',
    sortable: false,
    Header: Header,
    Cell: Cell,
    width: '120px'
};

// PublicationStatus and status come straight from the content table: their cells were written
// against the same NodeFields shape this dialog queries. The name column keeps that descriptor
// but swaps the cell, so a row pulled in by a reference can say so. The fixed columns are
// narrower than in the content table: the dialog is narrower too, and the name is what a
// publisher reads first. The status marker leads the row, as in the content table.
const columns = [
    publicationStatus,
    selectionColumn,
    {...name, Cell: CellPublicationName},
    {...status, width: '120px'},
    blockedReason,
    lastPublication,
    lastModifiedOn,
    modifiedBy,
    rowActions
].map(column => ({...column, sortable: false}));

export const PublicationTable = ({rows, flat, openIds, selection, previewPath, onToggleOpen, onToggleRow, onToggleAll, onPreview}) => {
    const {
        getTableProps,
        getTableBodyProps,
        headerGroups,
        rows: tableRows,
        prepareRow
    } = useTable(
        {
            columns,
            data: rows,
            flat,
            selection,
            onToggleRow,
            onToggleAll,
            // Read by CellPublicationName, which turns a previewable name into a button.
            onPreview,
            getRowId: row => row.id,
            isExpanded: row => openIds.indexOf(row.id) > -1,
            onExpand: (id, value) => onToggleOpen(id, value)
        },
        useExpandedControlled,
        useLocalRowSelection
    );

    return (
        <div className={clsx('flexFluid', 'flexCol_nowrap', styles.tableWrapper)}>
            <Table aria-labelledby="publication-table"
                   data-cm-role="table-content-list"
                   style={{width: '100%', minWidth: '1100px'}}
                   {...getTableProps()}
            >
                <ContentListHeader headerGroups={headerGroups}/>
                <TableBody {...getTableBodyProps()}>
                    {tableRows.map(row => {
                        prepareRow(row);
                        return (
                            <TableRow key={row.original.id}
                                      data-cm-role="table-content-list-row"
                                      className={clsx(css.tableRow)}
                                      isHighlighted={Boolean(previewPath) && row.original.path === previewPath && !row.original.isSynthetic}
                                      {...row.getRowProps()}
                            >
                                {row.cells.map(cell => (
                                    <React.Fragment key={cell.column.id}>{cell.render('Cell')}</React.Fragment>
                                ))}
                            </TableRow>
                        );
                    })}
                </TableBody>
            </Table>
        </div>
    );
};

PublicationTable.propTypes = {
    rows: PropTypes.array.isRequired,
    flat: PropTypes.array.isRequired,
    openIds: PropTypes.array.isRequired,
    selection: PropTypes.instanceOf(Set).isRequired,
    previewPath: PropTypes.string,
    onToggleOpen: PropTypes.func.isRequired,
    onToggleRow: PropTypes.func.isRequired,
    onToggleAll: PropTypes.func.isRequired,
    onPreview: PropTypes.func
};
