import {makePropGetter, ensurePluginOrder} from 'react-table';
import {collectSelectableIds} from '../../publicationTree';

/*
 * A local-state clone of ContentTable's useRowSelection.
 *
 * Deliberately a clone, not a parameterisation of the original: that plugin sits on the hot path
 * of the main content table, its shift-range and select-all paths have no tests, and the
 * semantics here genuinely differ —
 *   - rows are keyed by the publication item id, not by `row.original.path` (the same path
 *     appears once per language as soon as language tabs land, and `nodeIdentifier` can be null);
 *   - select-all counts only publishable rows, otherwise the header checkbox is permanently
 *     indeterminate;
 *   - toggling a row carries its whole subtree, so a group goes in or out in one click;
 *   - the nodes the publisher acted on are locked in, and nothing else is.
 *
 * The hook names and pluginName are kept identical so a later consolidation is mechanical.
 */

const selectionStateOf = (row, selection) => {
    const ids = collectSelectableIds(row.original);
    const selected = ids.filter(id => selection.has(id));

    return {
        ids,
        isChecked: ids.length > 0 && selected.length === ids.length,
        isPartial: selected.length > 0 && selected.length < ids.length
    };
};

/**
 * What a row's checkbox draws.
 *
 * A row with a blocked reason will not go live whatever its children do, so a tick on it - or a
 * dash - would say the opposite of the reason column next to it. Its children keep their own
 * checkboxes. Structural rows carry no reason and stay tri-state over their subtree.
 *
 * @param {object} row a react-table row
 * @param {Set} selection the ids currently ticked
 * @returns {{checked: boolean, indeterminate: boolean, disabled: boolean}} the checkbox state
 */
export const rowCheckboxState = (row, selection) => {
    if (row.original.blockedReason) {
        return {checked: false, indeterminate: false, disabled: true};
    }

    const {ids, isChecked, isPartial} = selectionStateOf(row, selection);
    // Locked means "the publisher asked to publish this node", so it goes live either way.
    // UX only: the server recomputes the set regardless of what the client sends.
    const isLocked = Boolean(row.original.isLockedRow);

    return {
        checked: isLocked || isChecked,
        indeterminate: !isLocked && isPartial,
        disabled: isLocked || ids.length === 0
    };
};

const defaultGetToggleRowSelectedProps = (props, {instance, row}) => [
    props,
    {
        ...rowCheckboxState(row, instance.selection),
        onChange: () => instance.toggleRowSelected(row)
    }
];

const defaultGetToggleAllRowsSelectedProps = (props, {instance}) => {
    const {selectableIds, selection} = instance;
    const selectedCount = selectableIds.filter(id => selection.has(id)).length;

    return [
        props,
        {
            checked: selectedCount > 0,
            indeterminate: selectedCount > 0 && selectedCount < selectableIds.length,
            disabled: selectableIds.length === 0,
            onChange: () => instance.onToggleAll(selectedCount < selectableIds.length)
        }
    ];
};

function useInstance(instance) {
    const {plugins, selection, flat = [], onToggleRow, onToggleAll} = instance;

    ensurePluginOrder(plugins, ['useExpanded'], 'useRowSelection');

    const selectableIds = flat.filter(item => item.publishable).map(item => item.id);

    const toggleRowSelected = row => {
        if (row.original.isLockedRow || row.original.blockedReason) {
            return;
        }

        const {ids, isChecked} = selectionStateOf(row, selection);
        if (ids.length === 0) {
            return;
        }

        // Selecting a parent takes its whole subtree in; unselecting takes it all out. Each
        // child can still be toggled on its own afterwards.
        onToggleRow(ids, !isChecked);
    };

    Object.assign(instance, {selectableIds, toggleRowSelected, selection, onToggleAll});

    // HeaderSelection destructures this straight off the instance and calls it
    // (headers.jsx:8-10). Without it the header cell throws and React unmounts the whole
    // dialog — a blank screen, not a broken checkbox.
    instance.getToggleAllRowsSelectedProps = makePropGetter(
        instance.getHooks().getToggleAllRowsSelectedProps,
        {instance}
    );
}

function prepareRow(row, {instance}) {
    row.getToggleRowSelectedProps = makePropGetter(
        instance.getHooks().getToggleRowSelectedProps,
        {instance, row}
    );
}

export const useLocalRowSelection = hooks => {
    hooks.getToggleRowSelectedProps = [defaultGetToggleRowSelectedProps];
    hooks.getToggleAllRowsSelectedProps = [defaultGetToggleAllRowsSelectedProps];
    hooks.useInstance.push(useInstance);
    hooks.prepareRow.push(prepareRow);
};

useLocalRowSelection.pluginName = 'useRowSelection';
