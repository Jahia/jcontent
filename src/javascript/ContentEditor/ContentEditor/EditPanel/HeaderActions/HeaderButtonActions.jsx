import React from 'react';
import {DisplayAction} from '@jahia/ui-extender';
import {getButtonRenderer} from '~/utils/getButtonRenderer';
import styles from './HeaderButtonActions.scss';
import PropTypes from 'prop-types';

const ButtonRenderer = getButtonRenderer({
    defaultButtonProps: {
        variant: 'ghost',
        className: styles.button
    }
});

const HeaderButtonActions = ({actionKeys}) => {
    if (actionKeys.length === 0) {
        return null;
    }

    const buttons = actionKeys.map(actionKey => (
        <DisplayAction
            key={actionKey}
            actionKey={actionKey}
            render={ButtonRenderer}
            data-sel-role={`headerAction-${actionKey}`}
        />
    ));

    return (
        <div className={styles.container}>
            {buttons}
        </div>
    );
};

HeaderButtonActions.propTypes = {
    actionKeys: PropTypes.arrayOf(PropTypes.string).isRequired
};

export default HeaderButtonActions;
