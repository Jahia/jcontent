import {useDrag, useDrop} from 'react-dnd';
import {useCallback, useRef, useState} from 'react';
import {uniqueId} from 'lodash';

export function onListIndexReorder(list, dragIndex, hoverIndex) {
    const newList = [...list]; // Create a copy of the original list
    const [draggedItem] = newList.splice(dragIndex, 1); // Remove the dragged item
    newList.splice(hoverIndex, 0, draggedItem); // Insert the dragged item at the hover position
    return newList;
}

function groupByKey(entries, keyOf, valueOf) {
    const groups = new Map();
    entries.forEach((entry, index) => {
        const key = keyOf(entry, index);
        groups.set(key, [...(groups.get(key) ?? []), valueOf(entry)]);
    });
    return groups;
}

// An item takes the id of a previous drag item with the same key, and a new key takes a new id
function makeDragItems(items, keys, previous = []) {
    const idsByKey = groupByKey(previous, ({key}) => key, ({id}) => id);
    return items.map((item, index) => ({
        item,
        index,
        slot: index,
        key: keys?.[index],
        id: (keys && idsByKey.get(keys[index])?.shift()) ?? uniqueId()
    }));
}

function updateDragItems(items, reorderedItems) {
    return items.map((item, index) => {
        return {...reorderedItems[index], item, index};
    });
}

// While the keys are unchanged, the item at the slot of a drag item has its key, even when keys repeat
function refreshDragItems(reorderedItems, items) {
    return reorderedItems.map(dragItem => ({...dragItem, item: items[dragItem.slot] ?? dragItem.item}));
}

function haveSameKeys(keys, previousKeys) {
    return Boolean(previousKeys) && keys.length === previousKeys.length && keys.every((key, index) => key === previousKeys[index]);
}

function getOptions(settleOrOptions) {
    return typeof settleOrOptions === 'function' ? {settle: settleOrOptions} : (settleOrOptions ?? {});
}

/**
 * Custom hook to manage the reordering of a list of items.
 * It initializes the list with drag items and provides functions to handle reordering and resetting the list.
 * With getKey, the drag id of an item follows its key, a reset included. While the list of keys stays the same, the
 * drag order stays and each item shows its latest contents; a change of that list rebuilds the order from the items.
 * Without getKey, the ids follow the positions, and a change of length or a reset gives new ids.
 * @param {array} items    array of items to be reordered
 * @param {function|object} [settleOrOptions]    the settle function, or an object with these properties:
 * @param {function} [settleOrOptions.settle]    given the drag items before and after a hover reorder, returns the drag items to show
 * @param {function} [settleOrOptions.getKey]    given an item and its index, returns the key that identifies the item
 * @returns {object}    object containing the reordered items, handleReorder function, and reset function
 */
export function useReorderList(items, settleOrOptions) {
    const {settle, getKey} = getOptions(settleOrOptions);
    const keys = getKey ? items.map(getKey) : null;
    // Without a key, only the contents tell a change, because Formik does not keep the same values between two renders
    const fingerprint = getKey ? null : JSON.stringify(items);
    const sourceRef = useRef({items, keys, fingerprint});

    const [reorderedItems, setReorderedItems] = useState(() => makeDragItems(items, keys));
    const settleRef = useRef(settle);
    settleRef.current = settle;
    const latestRef = useRef({items, keys});
    latestRef.current = {items, keys};

    const reset = useCallback(() => {
        setReorderedItems(previous => makeDragItems(latestRef.current.items, latestRef.current.keys, previous));
    }, []);

    const handleReorder = useCallback((dragIndex, hoverIndex) => {
        setReorderedItems(storedItems => {
            // Settle reads the latest contents, as the list shows them
            const prevItems = latestRef.current.keys ? refreshDragItems(storedItems, latestRef.current.items) : storedItems;
            const reordered = onListIndexReorder(prevItems, dragIndex, hoverIndex);
            return (settleRef.current ? settleRef.current(prevItems, reordered) : reordered).map((item, index) => ({...item, index}));
        });
    }, []);

    const source = sourceRef.current;
    const hasChanged = getKey ? !haveSameKeys(keys, source.keys) : fingerprint !== source.fingerprint;
    if (hasChanged) {
        // Set during the render, so that this render already shows the latest items
        let newReorderedItems;
        if (getKey) {
            newReorderedItems = makeDragItems(items, keys, reorderedItems);
        } else if (source.items.length === items.length) {
            newReorderedItems = updateDragItems(items, reorderedItems);
        } else {
            newReorderedItems = makeDragItems(items, null);
        }

        setReorderedItems(newReorderedItems);
        sourceRef.current = {items, keys, fingerprint};
        return {reorderedItems: newReorderedItems, handleReorder, reset};
    }

    return {
        reorderedItems: getKey ? refreshDragItems(reorderedItems, items) : reorderedItems,
        handleReorder,
        reset
    };
}

/**
 * Custom hook to handle the drop event for reordering items.
 * This hook main purpose is to provide a reusable hover function, designed to work with useReorderList
 * @param {object} args    object contains the following properties:
 * @param {object} args.ref    reference to the drop target
 * @param {number} args.index    index of the item being hovered
 * @param {function} args.onReorder    function to call when the item is reordered during hover
 * @param {object} useDropArgs    additional arguments for the useDrop hook
 */
export function useReorderDrop(args, useDropArgs) {
    const hover = (item, monitor) => {
        if (!args.ref.current) {
            return;
        }

        const dragIndex = item.index;
        const hoverIndex = args.index;
        // Don't replace items with themselves
        if (dragIndex === hoverIndex) {
            return;
        }

        // Determine rectangle on screen
        const hoverBoundingRect = args.ref.current?.getBoundingClientRect();
        // Get vertical middle
        const hoverMiddleY =
            (hoverBoundingRect.bottom - hoverBoundingRect.top) / 2;
        // Determine mouse position
        const clientOffset = monitor.getClientOffset();
        // Get pixels to the top
        const hoverClientY = clientOffset.y - hoverBoundingRect.top;
        // Only perform the move when the mouse has crossed half of the items height
        // When dragging downwards, only move when the cursor is below 50%
        // When dragging upwards, only move when the cursor is above 50%
        // Dragging downwards
        if (dragIndex < hoverIndex && hoverClientY < hoverMiddleY) {
            return;
        }

        // Dragging upwards
        if (dragIndex > hoverIndex && hoverClientY > hoverMiddleY) {
            return;
        }

        console.log(`[useDrop] Reordering from index ${dragIndex} to index ${hoverIndex}`);

        // Time to actually perform the action
        args.onReorder(dragIndex, hoverIndex);
        // Note: we're mutating the monitor item here!
        // Generally it's better to avoid mutations,
        // but it's good here for the sake of performance
        // to avoid expensive index searches.
        item.index = hoverIndex;
    };

    return useDrop({
        ...useDropArgs,
        collect(monitor) {
            return {
                handlerId: monitor.getHandlerId()
            };
        },
        hover
    });
}

/*
    * @param {object} args    object contains the following properties:
    * @param {object} args.item    item being dragged
    * @param {function} args.onDrop    function to call when the item is dropped
    * @param {function} args.onAbort    function to call when the drag is aborted
    * @param {object} useDragArgs    additional arguments for the useDrag hook
 */
export function useReorderDrag(args, useDragArgs) {
    return useDrag({
        ...useDragArgs,
        collect(monitor) {
            return {
                isDragging: monitor.isDragging()
            };
        },
        item: () => {
            return args.item;
        },
        end: (item, monitor) => {
            if (monitor.didDrop()) {
                args?.onDrop();
            } else {
                args?.onAbort();
            }
        }
    });
}
