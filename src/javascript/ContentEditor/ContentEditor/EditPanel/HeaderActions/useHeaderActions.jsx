import React, {useCallback, useEffect, useState} from 'react';
import PropTypes from 'prop-types';
import {DisplayAction} from '@jahia/ui-extender';
import {getActionKeys, getButtonLimitValue} from './utils.headerActions';

// An action hides itself with isVisible={false}, or by not calling its renderer at all
const VisibilityProbe = ({actionKey, isVisible, onVisibilityChange}) => {
    useEffect(() => {
        onVisibilityChange(actionKey, isVisible !== false);
        return () => onVisibilityChange(actionKey, false);
    }, [actionKey, isVisible, onVisibilityChange]);

    return null;
};

VisibilityProbe.propTypes = {
    actionKey: PropTypes.string.isRequired,
    isVisible: PropTypes.bool,
    onVisibilityChange: PropTypes.func.isRequired
};

export const useHeaderActions = (targetActionKey = 'content-editor/header/3dots') => {
    const [visibility, setVisibility] = useState({});

    const onVisibilityChange = useCallback((actionKey, isVisible) => {
        setVisibility(previous => (previous[actionKey] === isVisible ? previous : {...previous, [actionKey]: isVisible}));
    }, []);

    const actionKeys = getActionKeys(targetActionKey);
    const visibleActionKeys = actionKeys.filter(actionKey => visibility[actionKey]);
    const limit = getButtonLimitValue();

    return {
        buttonActionKeys: visibleActionKeys.slice(0, limit),
        menuActionKeys: visibleActionKeys.slice(limit),
        visibilityProbes: actionKeys.map(actionKey => (
            <DisplayAction
                key={actionKey}
                actionKey={actionKey}
                render={VisibilityProbe}
                onVisibilityChange={onVisibilityChange}
            />
        ))
    };
};
