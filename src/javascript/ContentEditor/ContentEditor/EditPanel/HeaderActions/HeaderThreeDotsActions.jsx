import React, {useState} from 'react';
import {DisplayAction} from '@jahia/ui-extender';
import {Button, Menu, MoreVert} from '@jahia/moonstone';
import {MenuItemRenderer} from '~/JContent/MenuItemRenderer';
import PropTypes from 'prop-types';

const HeaderThreeDotsActions = ({actionKeys}) => {
    const menuContainerRef = React.useRef(null);
    const [anchorEl, setAnchorEl] = useState(null);

    if (actionKeys.length === 0) {
        return null;
    }

    return (
        <div ref={menuContainerRef}>
            <Button
                variant="ghost"
                icon={<MoreVert/>}
                onClick={() => setAnchorEl(menuContainerRef)}
            />
            <Menu
                isDisplayed={Boolean(anchorEl)}
                anchorEl={anchorEl}
                transformElOrigin={{vertical: 'top', horizontal: 'right'}}
                onClose={() => setAnchorEl(null)}
            >
                {actionKeys.map(actionKey => (
                    <DisplayAction
                        key={actionKey}
                        actionKey={actionKey}
                        render={MenuItemRenderer}
                        data-sel-role={`headerAction-${actionKey}`}
                    />
                ))}
            </Menu>
        </div>
    );
};

HeaderThreeDotsActions.propTypes = {
    actionKeys: PropTypes.arrayOf(PropTypes.string).isRequired
};

export default HeaderThreeDotsActions;
